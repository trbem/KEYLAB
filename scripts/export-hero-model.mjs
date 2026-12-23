#!/usr/bin/env node
/**
 * 首页 3D 模型导出工具（开发期）：
 * 把 public/models/*.glb 按层三角化，输出二进制 STL，供 3D设计 查看器做多角度结构核对。
 * 纯 Node 实现，不依赖 three/DOM（GLB 内含贴图，Node 端无法解码图片）。
 *
 * 用法：node scripts/export-hero-model.mjs [--model <glb>] [--out <dir>]
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const CHUNK_JSON = 0x4e4f534a;
const CHUNK_BIN = 0x004e4942;
const MILLIMETERS = 1000;

const LAYER_RULES = [
  { pattern: /^Keycap\s/i, layer: 'keycaps' },
  { pattern: /^Switch mounting plate/i, layer: 'plate' },
  { pattern: /^Switch\s/i, layer: 'switches' },
  { pattern: /circuit/i, layer: 'pcb' },
  { pattern: /plate support|seated plate screw/i, layer: 'plate' },
  { pattern: /case/i, layer: 'case' },
  { pattern: /usb|rubber isolation foot/i, layer: 'trim' },
];

function layerOf(name) {
  const value = (name || '').trim();
  for (const rule of LAYER_RULES) {
    if (rule.pattern.test(value)) return rule.layer;
  }
  return 'trim';
}

function parseArgs(argv) {
  const options = {
    model: 'public/models/innerscene-75-case.glb',
    out: 'tools/hero-export',
  };
  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    if (arg === '--out' || arg === '-o') options.out = argv[(index += 1)];
    else if (arg === '--model' || arg === '-m') options.model = argv[(index += 1)];
  }
  return options;
}

function readGlb(path) {
  const buffer = readFileSync(path);
  if (buffer.readUInt32LE(0) !== 0x46546c67) throw new Error('不是 GLB 文件：' + path);
  let offset = 12;
  let json = null;
  let bin = null;
  while (offset + 8 <= buffer.length) {
    const length = buffer.readUInt32LE(offset);
    const type = buffer.readUInt32LE(offset + 4);
    const data = buffer.subarray(offset + 8, offset + 8 + length);
    if (type === CHUNK_JSON) json = JSON.parse(data.toString('utf8'));
    else if (type === CHUNK_BIN) bin = data;
    offset += 8 + length + ((4 - (length % 4)) % 4);
  }
  if (!json || !bin) throw new Error('GLB 缺少 JSON 或 BIN 区块');
  return { json, bin };
}

const COMPONENT_SIZE = { 5120: 1, 5121: 1, 5122: 2, 5123: 2, 5125: 4, 5126: 4 };
const TYPE_COUNT = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT2: 4, MAT3: 9, MAT4: 16 };

function readComponent(bin, offset, componentType) {
  switch (componentType) {
    case 5120:
      return bin.readInt8(offset);
    case 5121:
      return bin.readUInt8(offset);
    case 5122:
      return bin.readInt16LE(offset);
    case 5123:
      return bin.readUInt16LE(offset);
    case 5125:
      return bin.readUInt32LE(offset);
    case 5126:
      return bin.readFloatLE(offset);
    default:
      return 0;
  }
}

function readAccessor(gltf, bin, index) {
  const accessor = gltf.accessors[index];
  const view = gltf.bufferViews[accessor.bufferView];
  const components = TYPE_COUNT[accessor.type] || 1;
  const size = COMPONENT_SIZE[accessor.componentType] || 4;
  const base = (view.byteOffset || 0) + (accessor.byteOffset || 0);
  const stride = view.byteStride || components * size;
  const values = new Float32Array(accessor.count * components);
  for (let item = 0; item < accessor.count; item += 1) {
    const start = base + item * stride;
    for (let component = 0; component < components; component += 1) {
      values[item * components + component] = readComponent(
        bin,
        start + component * size,
        accessor.componentType,
      );
    }
  }
  return { values, components };
}

function quaternionMatrix(rotation) {
  const [x, y, z, w] = rotation;
  return [
    1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w),
    2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w),
    2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y),
  ];
}

function nodeTransform(node) {
  const translation = node.translation || [0, 0, 0];
  const scale = node.scale || [1, 1, 1];
  const rotation = node.rotation ? quaternionMatrix(node.rotation) : [1, 0, 0, 0, 1, 0, 0, 0, 1];
  return { translation, scale, rotation };
}

function applyTransform(transform, x, y, z) {
  const { translation, scale, rotation } = transform;
  const sx = x * scale[0];
  const sy = y * scale[1];
  const sz = z * scale[2];
  return [
    rotation[0] * sx + rotation[3] * sy + rotation[6] * sz + translation[0],
    rotation[1] * sx + rotation[4] * sy + rotation[7] * sz + translation[1],
    rotation[2] * sx + rotation[5] * sy + rotation[8] * sz + translation[2],
  ];
}

function normalOf(a, b, c) {
  const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
  const v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
  const n = [
    u[1] * v[2] - u[2] * v[1],
    u[2] * v[0] - u[0] * v[2],
    u[0] * v[1] - u[1] * v[0],
  ];
  const length = Math.hypot(n[0], n[1], n[2]);
  if (!length) return [0, 0, 0];
  return [n[0] / length, n[1] / length, n[2] / length];
}

function collectTriangles(gltf, bin) {
  const layers = new Map();
  const nodes = gltf.nodes || [];
  nodes.forEach((node) => {
    if (node.mesh === undefined) return;
    const mesh = gltf.meshes[node.mesh];
    const transform = nodeTransform(node);
    (mesh.primitives || []).forEach((primitive) => {
      if (primitive.mode !== undefined && primitive.mode !== 4) return;
      const position = readAccessor(gltf, bin, primitive.attributes.POSITION);
      const indices = primitive.indices !== undefined
        ? readAccessor(gltf, bin, primitive.indices)
        : null;
      const count = indices
        ? indices.values.length
        : position.values.length / position.components;
      const layer = layerOf(node.name);
      if (!layers.has(layer)) layers.set(layer, []);
      const triangles = layers.get(layer);
      for (let index = 0; index + 2 < count; index += 3) {
        const corners = [index, index + 1, index + 2].map((step) => {
          const source = indices ? indices.values[step] : step;
          const base = source * position.components;
          return applyTransform(
            transform,
            position.values[base],
            position.values[base + 1],
            position.values[base + 2],
          );
        });
        triangles.push({ corners, normal: normalOf(corners[0], corners[1], corners[2]) });
      }
    });
  });
  return layers;
}

function writeStl(path, triangles) {
  const buffer = Buffer.alloc(84 + triangles.length * 50);
  buffer.write('KEYLAB hero model export (mm)', 0, 'ascii');
  buffer.writeUInt32LE(triangles.length, 80);
  let offset = 84;
  triangles.forEach((triangle) => {
    buffer.writeFloatLE(triangle.normal[0] * MILLIMETERS, offset);
    buffer.writeFloatLE(triangle.normal[1] * MILLIMETERS, offset + 4);
    buffer.writeFloatLE(triangle.normal[2] * MILLIMETERS, offset + 8);
    offset += 12;
    triangle.corners.forEach((corner) => {
      buffer.writeFloatLE(corner[0] * MILLIMETERS, offset);
      buffer.writeFloatLE(corner[1] * MILLIMETERS, offset + 4);
      buffer.writeFloatLE(corner[2] * MILLIMETERS, offset + 8);
      offset += 12;
    });
    buffer.writeUInt16LE(0, offset);
    offset += 2;
  });
  writeFileSync(path, buffer);
  return buffer.length;
}

const options = parseArgs(process.argv.slice(2));
const modelPath = resolve(process.cwd(), options.model);
const outDir = resolve(process.cwd(), options.out);
const { json, bin } = readGlb(modelPath);
const layers = collectTriangles(json, bin);
mkdirSync(outDir, { recursive: true });

const summary = [];
const all = [];
layers.forEach((triangles, layer) => {
  const path = resolve(outDir, layer + '.stl');
  const bytes = writeStl(path, triangles);
  summary.push(layer + ': ' + triangles.length + ' 三角形, ' + bytes + ' B');
  all.push(...triangles);
});
writeStl(resolve(outDir, 'keyboard.stl'), all);

console.log('模型：' + modelPath);
console.log('输出：' + outDir);
summary.forEach((line) => console.log('  ' + line));
console.log('  keyboard.stl: ' + all.length + ' 三角形');
console.log('单位：毫米（GLB 米制 ×1000）');
