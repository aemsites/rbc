import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const cards = readFileSync(resolve(__dirname, '../../../blocks/cards/cards.css'), 'utf8');
const styles = readFileSync(resolve(__dirname, '../../../styles/styles.css'), 'utf8');

function luminance(hex) {
  const [r, g, b] = hex.match(/[\da-f]{2}/gi).map((part) => {
    const channel = parseInt(part, 16) / 255;
    return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
  });
  return r * 0.2126 + g * 0.7152 + b * 0.0722;
}

describe('solid yellow card link contrast', () => {
  const rule = cards.match(/\.cards\.tile > ul > li\.tile-yellow:not\(\.tile-photo\)\s*\{([^}]+)\}/)?.[1] || '';
  const token = (name) => styles.match(new RegExp(`${name}:\\s*(#[\\da-f]+)`, 'i'))?.[1];

  test.each(['--link-color', '--link-hover-color'])('%s meets normal-text AA contrast', (property) => {
    const colorToken = rule.match(new RegExp(`${property}:\\s*var\\((--[\\w-]+)\\)`))?.[1];
    expect(colorToken).toBeDefined();
    const foreground = luminance(token(colorToken));
    const background = luminance(token('--rbc-yellow'));
    const ratio = (Math.max(foreground, background) + 0.05)
      / (Math.min(foreground, background) + 0.05);
    expect(ratio).toBeGreaterThanOrEqual(4.5);
  });
});
