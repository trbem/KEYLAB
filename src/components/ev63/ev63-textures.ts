'use client';

import { CanvasTexture, SRGBColorSpace } from 'three';
import { EV63_KEY_COUNT, ev63Keys } from '@/data/ev63-layout';

const ATLAS_COLUMNS = 8;
const ATLAS_CELL = 128;

export type Ev63LegendAtlas = {
  texture: CanvasTexture;
  /** keyId -> [u0, v0, u1, v1] */
  uv: Record<string, [number, number, number, number]>;
};

function legendFontSize(label: string): number {
  if (label.length <= 1) return 60;
  if (label.length <= 3) return 42;
  return 28;
}

/** 键帽图例图集：所有图例画在同一张贴图上，键帽面片只改 UV，避免 64 张贴图。 */
export function buildEv63LegendAtlas(legendColor: string): Ev63LegendAtlas {
  const rows = Math.ceil(EV63_KEY_COUNT / ATLAS_COLUMNS);
  const canvas = document.createElement('canvas');
  canvas.width = ATLAS_COLUMNS * ATLAS_CELL;
  canvas.height = rows * ATLAS_CELL;
  const context = canvas.getContext('2d');
  const uv: Record<string, [number, number, number, number]> = {};

  ev63Keys.forEach((key, index) => {
    const column = index % ATLAS_COLUMNS;
    const row = Math.floor(index / ATLAS_COLUMNS);
    const originX = column * ATLAS_CELL;
    const originY = row * ATLAS_CELL;
    if (context && key.label !== 'Space') {
      context.clearRect(originX, originY, ATLAS_CELL, ATLAS_CELL);
      context.fillStyle = legendColor;
      context.textAlign = 'center';
      context.textBaseline = 'middle';
      context.font = `700 ${legendFontSize(key.label)}px "Segoe UI", Arial, sans-serif`;
      context.fillText(
        key.label,
        originX + ATLAS_CELL / 2,
        originY + ATLAS_CELL / 2 + (key.sub ? 8 : 0),
        ATLAS_CELL * 0.84,
      );
      if (key.sub) {
        context.textAlign = 'left';
        context.textBaseline = 'top';
        context.font = '600 28px "Segoe UI", Arial, sans-serif';
        context.fillText(key.sub, originX + 14, originY + 12);
      }
    }
    uv[key.id] = [
      column / ATLAS_COLUMNS,
      1 - (row + 1) / rows,
      (column + 1) / ATLAS_COLUMNS,
      1 - row / rows,
    ];
  });

  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.anisotropy = 4;
  texture.needsUpdate = true;
  return { texture, uv };
}

/** 底部锻造碳纤维面板的示意贴图。 */
export function buildCarbonTexture(): CanvasTexture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const context = canvas.getContext('2d');
  if (context) {
    context.fillStyle = '#171a1f';
    context.fillRect(0, 0, size, size);
    const cell = size / 4;
    for (let row = 0; row < 4; row += 1) {
      for (let column = 0; column < 4; column += 1) {
        const gradient = context.createLinearGradient(
          column * cell,
          row * cell,
          (column + 1) * cell,
          (row + 1) * cell,
        );
        gradient.addColorStop(0, '#2b3038');
        gradient.addColorStop(0.5, '#13161b');
        gradient.addColorStop(1, '#262b33');
        context.fillStyle = gradient;
        context.fillRect(column * cell, row * cell, cell, cell);
      }
    }
  }
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.wrapS = texture.wrapT = 1000;
  texture.repeat.set(6, 1);
  texture.needsUpdate = true;
  return texture;
}

/** 上盖右上角的型号铭牌贴图。 */
export function buildBadgeTexture(text: string): CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 96;
  const context = canvas.getContext('2d');
  if (context) {
    context.clearRect(0, 0, canvas.width, canvas.height);
    context.fillStyle = '#8b93a3';
    context.textAlign = 'right';
    context.textBaseline = 'middle';
    context.font = '700 62px "Segoe UI", Arial, sans-serif';
    context.fillText(text, 244, 52);
  }
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.needsUpdate = true;
  return texture;
}
