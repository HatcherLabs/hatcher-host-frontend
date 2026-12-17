import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const load = createRequire(import.meta.url);
const layoutLoad = createRequire(load.resolve('@solana/buffer-layout-utils'));
const layouts = load('@solana/buffer-layout-utils');

describe('unsigned SPL account fields', () => {
  it('resolves the reviewed JavaScript implementation in the actual dependency tree', () => {
    expect(layoutLoad('bigint-buffer/package.json').name).toBe('@hatcher/solana-layout-integers');
    expect(readFileSync(layoutLoad.resolve('bigint-buffer'), 'utf8')).toBe(
      readFileSync('vendor/solana-layout-integers/index.cjs', 'utf8'),
    );
  });

  for (const width of [8, 16, 24, 32]) {
    for (const little of [true, false]) {
      const field = 'u' + width * 8 + (little ? '' : 'be');
      it('preserves ' + field + ' values, offsets and byte order', () => {
        const layout = layouts[field]();
        const limit = 1n << BigInt(width * 8);
        for (const value of [0n, 1n, 9007199254740993n, limit / 2n + 257n, limit - 1n]) {
          const output = Buffer.alloc(width + 2, 0xab);
          expect(layout.encode(value, output, 1)).toBe(width);
          const expected = Buffer.from(value.toString(16).padStart(width * 2, '0'), 'hex');
          expect(output.toString('hex')).toBe('ab' + (little ? expected.reverse() : expected).toString('hex') + 'ab');
          expect(layout.decode(output, 1)).toBe(value);
        }
        expect(() => layout.encode(-1n, Buffer.alloc(width))).toThrow(RangeError);
        expect(() => layout.encode(limit, Buffer.alloc(width))).toThrow(RangeError);
      });
    }
  }
});
