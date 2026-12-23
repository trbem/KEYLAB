#!/usr/bin/env node
/**
 * EV63 程序化模型导出工具（开发期）：
 * 调用 src/lib/ev63-geometry.ts 的同一份几何，按层输出二进制 STL（毫米），
 * 供 3D设计 查看器做多角度结构核对。不依赖 three 的渲染与 DOM，也不需要 vite。
 *
 * 用法：node scripts/export-ev63-model.mjs [--out <dir>] [--explode]
 * 依赖：Node 22.18+ / 24（内置 stripTypeScriptTypes 与 registerHooks）。
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { registerHooks, stripTypeScriptTypes } from 'node:module';
import { dirname, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const MILLIMETERS = 1000;
const projectRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..');

function parseArgs(argv) {
  const options = { out: 'tools/ev63-export', explode: false };
  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    if (arg === '--out' || arg === '-o') options.out = argv[(index += 1)];
    else if (arg === '--explode') options.explode = true;
  }
  return options;
}

/** 让 Node 直接加载项目的 TS 源码：剥离类型、解析 @/ 别名与省略的 .ts 扩展名。 */
function registerTypeScriptHooks() {
  registerHooks({
    resolve(specifier, context, nextResolve) {
      let base = null;
      if (specifier.startsWith('@/')) {
        base = resolve(projectRoot, 'src', specifier.slice(2));
      } else if (specifier.startsWith('.') && context.parentURL?.startsWith('file:')) {
        base = resolve(dirname(fileURLToPath(context.parentURL)), specifier);
      }
      if (base && !/\.[cm]?[jt]s$/.test(base)) {
        return { url: pathToFileURL(`${base}.ts`).href, format: 'module', shortCircuit: true };
      }
      return nextResolve(specifier, context);
    },
    load(url, context, nextLoad) {
      if (url.startsWith('file:') && url.endsWith('.ts')) {
        const source = stripTypeScriptTypes(readFileSync(fileURLToPath(url), 'utf8'));
        return { format: 'module', source, shortCircuit: true };
      }
      return nextLoad(url, context);
    },
  });
}

async function loadModules() {
  registerTypeScriptHooks();
  const geometry = await import(
    pathToFileURL(resolve(projectRoot, 'src/lib/ev63-geometry.ts')).href
  );
  const model = await import(pathToFileURL(resolve(projectRoot, 'src/lib/ev63-model.ts')).href);
  return { geometry, model };
}

function normalOf(a, b, c) {
  const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
  const v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
  const n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
  const length = Math.hypot(n[0], n[1], n[2]) || 1;
  return [n[0] / length, n[1] / length, n[2] / length];
}

function writeStl(path, triangles) {
  const buffer = Buffer.alloc(84 + triangles.length * 50);
  buffer.write('KEYLAB EV63 (procedural, approximate)', 0, 'ascii');
  buffer.writeUInt32LE(triangles.length, 80);
  triangles.forEach((triangle, index) => {
    const offset = 84 + index * 50;
    const [a, b, c] = triangle;
    const normal = normalOf(a, b, c);
    buffer.writeFloatLE(normal[0], offset);
    buffer.writeFloatLE(normal[1], offset + 4);
    buffer.writeFloatLE(normal[2], offset + 8);
    [a, b, c].forEach((vertex, vertexIndex) => {
      const base = offset + 12 + vertexIndex * 12;
      buffer.writeFloatLE(vertex[0] * MILLIMETERS, base);
      buffer.writeFloatLE(vertex[1] * MILLIMETERS, base + 4);
      buffer.writeFloatLE(vertex[2] * MILLIMETERS, base + 8);
    });
    buffer.writeUInt16LE(0, offset + 48);
  });
  writeFileSync(path, buffer);
}

function applyMatrix(matrix, x, y, z) {
  const e = matrix.elements;
  return [
    e[0] * x + e[4] * y + e[8] * z + e[12],
    e[1] * x + e[5] * y + e[9] * z + e[13],
    e[2] * x + e[6] * y + e[10] * z + e[14],
  ];
}

/** 把几何（可带位移 / 斜面矩阵）展开为世界坐标三角形。 */
function triangulate(geometry, position, matrix) {
  const attribute = geometry.getAttribute('position');
  const index = geometry.getIndex();
  const triangles = [];
  const count = index ? index.count : attribute.count;
  const vertex = (i) => {
    const [x, y, z] = [attribute.getX(i), attribute.getY(i), attribute.getZ(i)];
    const moved = position ? [x + position[0], y + position[1], z + position[2]] : [x, y, z];
    return matrix ? applyMatrix(matrix, moved[0], moved[1], moved[2]) : moved;
  };
  for (let i = 0; i < count; i += 3) {
    const a = index ? index.getX(i) : i;
    const b = index ? index.getX(i + 1) : i + 1;
    const c = index ? index.getX(i + 2) : i + 2;
    triangles.push([vertex(a), vertex(b), vertex(c)]);
  }
  return triangles;
}

function boundsOf(triangles) {
  const min = [Infinity, Infinity, Infinity];
  const max = [-Infinity, -Infinity, -Infinity];
  triangles.forEach((triangle) =>
    triangle.forEach((vertex) =>
      vertex.forEach((value, axis) => {
        min[axis] = Math.min(min[axis], value);
        max[axis] = Math.max(max[axis], value);
      }),
    ),
  );
  return {
    min: min.map((value) => Number((value * MILLIMETERS).toFixed(3))),
    max: max.map((value) => Number((value * MILLIMETERS).toFixed(3))),
    size: max.map((value, axis) => Number(((value - min[axis]) * MILLIMETERS).toFixed(3))),
  };
}

const options = parseArgs(process.argv.slice(2));
const { geometry, model } = await loadModules();
const assembly = geometry.buildEv63Assembly();
const offsets = model.computeEv63ExplodeOffsets();
const stack = options.explode ? null : assembly.stack;

const layers = [
  ['keycaps', assembly.keycaps.flatMap((part) => triangulate(part.geometry, part.position, stack))],
  [
    'switches',
    [
      ...triangulate(assembly.switches.housing, null, stack),
      ...triangulate(assembly.switches.stem, null, stack),
    ],
  ],
  ['plate', triangulate(assembly.plate.geometry, assembly.plate.position, stack)],
  ['foam', triangulate(assembly.foam.geometry, assembly.foam.position, stack)],
  ['pcb', triangulate(assembly.pcb.geometry, assembly.pcb.position, stack)],
  [
    'case',
    [
      ...triangulate(assembly.caseBottom.geometry, assembly.caseBottom.position, null),
      ...triangulate(assembly.caseBezel.geometry, assembly.caseBezel.position, null),
    ],
  ],
];

mkdirSync(options.out, { recursive: true });
const report = [];
const all = [];
layers.forEach(([name, triangles]) => {
  if (options.explode && name !== 'case') {
    const lift = offsets[name];
    triangles.forEach((triangle) =>
      triangle.forEach((vertex) => {
        vertex[1] += lift;
      }),
    );
  }
  const file = `${options.out}/ev63-${name}.stl`;
  writeStl(file, triangles);
  all.push(...triangles);
  report.push({ layer: name, file, triangles: triangles.length, bounds: boundsOf(triangles) });
});
report.push({ layer: 'all', file: null, triangles: all.length, bounds: boundsOf(all) });
report.forEach((entry) => {
  const size = entry.bounds.size.map((value) => value.toFixed(1)).join(' × ');
  console.log(`${entry.layer.padEnd(9)} triangles=${String(entry.triangles).padStart(7)}  size=${size} mm`);
});
writeFileSync(
  `${options.out}/report.json`,
  JSON.stringify({ unit: 'mm', explode: options.explode, layers: report }, null, 2),
);
console.log('written to', options.out);
