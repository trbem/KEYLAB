/** EV63 60% ANSI 配列（依据 IQUNIX 官方产品图重建；单位为键位 U）。 */
/**
 * 注意：这是外观建模用的近似配列，只描述外观位置与图例，
 * 不代表任何真实配件的兼容关系或安装依据。
 */
export type Ev63KeyKind = 'alpha' | 'modifier' | 'accent' | 'arrow';

export type Ev63Key = {
  id: string;
  /** 主图例 */
  label: string;
  /** 次图例（数字行上档符号等） */
  sub?: string;
  /** 横向位置（U） */
  x: number;
  /** 行号，0 为数字行 */
  row: number;
  /** 键宽（U） */
  width: number;
  kind: Ev63KeyKind;
};

type Entry = string | [string, number] | [string, number, string];

const rows: Entry[][] = [
  [
    'Esc',
    ['1', 1, '!'],
    ['2', 1, '@'],
    ['3', 1, '#'],
    ['4', 1, '$'],
    ['5', 1, '%'],
    ['6', 1, '^'],
    ['7', 1, '&'],
    ['8', 1, '*'],
    ['9', 1, '('],
    ['0', 1, ')'],
    ['-', 1, '_'],
    ['=', 1, '+'],
    ['Backspace', 2.25],
  ],
  [['Shift', 2.25], ...'ZXCVBNM'.split(''), [',', 1, '<'], ['.', 1, '>'], ['/', 1, '?'], 'Super', 'Up', 'Del'],
  [['Tab', 1.5], ...'QWERTYUIOP'.split(''), ['[', 1, '{'], [']', 1, '}'], ['\\', 1.75, '|']],
  [['Caps', 1.75], ...'ASDFGHJKL'.split(''), [';', 1, ':'], ["'", 1, '"'], ['Enter', 2.5]],
  [['Ctrl', 1.25], ['Win', 1.25], ['Alt', 1.25], ['Space', 6.25], ['Alt', 1.25], 'Fn', 'Left', 'Down', 'Right'],
];

const MODIFIER_LABELS = new Set([
  'Esc',
  'Tab',
  'Caps',
  'Shift',
  'Ctrl',
  'Win',
  'Alt',
  'Space',
  'Fn',
  'Super',
  'Backspace',
  'Enter',
  'Del',
]);

const ARROW_LABELS = new Set(['Up', 'Left', 'Down', 'Right']);

export function ev63KeyKind(label: string): Ev63KeyKind {
  if (ARROW_LABELS.has(label)) return 'arrow';
  if (label === 'Esc' || label === 'Enter') return 'accent';
  if (MODIFIER_LABELS.has(label)) return 'modifier';
  return 'alpha';
}

export const ev63Keys: Ev63Key[] = rows.flatMap((entries, row) => {
  let x = 0;
  return entries.map((entry, index) => {
    const [label, width, sub] = typeof entry === 'string' ? [entry, 1, undefined] : entry;
    const key: Ev63Key = {
      id: `r${row}-${index}`,
      label,
      ...(sub ? { sub } : {}),
      x,
      row,
      width,
      kind: ev63KeyKind(label),
    };
    x += width;
    return key;
  });
});

export const EV63_ROW_COUNT = rows.length;
export const EV63_KEY_COUNT = ev63Keys.length;
export const EV63_LAYOUT_WIDTH = ev63Keys.reduce(
  (max, key) => Math.max(max, key.x + key.width),
  0,
);
