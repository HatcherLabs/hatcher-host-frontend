'use strict';

const { Buffer } = require('buffer');

// Only the unsigned, fixed-width layouts used by @solana/buffer-layout-utils.
// Never round via Number or accept an amount that does not fit the field.
function checkWidth(width) {
  if (!Number.isInteger(width) || width < 1 || width > 32) {
    throw new RangeError('Expected a 1 to 32 byte unsigned integer');
  }
}

function decode(bytes, little) {
  checkWidth(bytes.length);
  let result = 0n;
  for (let i = 0; i < bytes.length; i++) {
    result = (result << 8n) | BigInt(bytes[little ? bytes.length - 1 - i : i]);
  }
  return result;
}

function encode(value, width, little) {
  checkWidth(width);
  if (typeof value !== 'bigint' || value < 0n || value >= (1n << BigInt(width * 8))) {
    throw new RangeError('Unsigned amount outside layout range');
  }
  const bytes = Buffer.alloc(width);
  for (let i = 0; i < width; i++) {
    bytes[little ? i : width - 1 - i] = Number(value & 255n);
    value >>= 8n;
  }
  return bytes;
}

exports.toBigIntLE = bytes => decode(bytes, true);
exports.toBigIntBE = bytes => decode(bytes, false);
exports.toBufferLE = (value, width) => encode(value, width, true);
exports.toBufferBE = (value, width) => encode(value, width, false);
