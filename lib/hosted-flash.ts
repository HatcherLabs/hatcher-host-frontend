import { getLegacyHostedProxyProviderPrefix } from './legacy-hosted-model';

export const FLASH_1214 = 'venice/deepseek-v4-1-flash-1214';
// Exact hosted aliases only. Never apply to user-supplied provider credentials or historical usage.
const retirements = new Map<string, string>([
  ['deepseek/deepseek-v4.1-flash-1017', 'venice/deepseek-v4-1-flash-1214'],
  ['deepseek-v4-1-flash-1017', 'venice/deepseek-v4-1-flash-1214'],
  ['venice/deepseek-v4-1-flash-1017', 'venice/deepseek-v4-1-flash-1214'],
  ['venice/deepseek-v4-flash-0731-fast', 'venice/deepseek-v4-1-flash-1214'],
  ['deepseek-v4-flash-0731-fast', 'venice/deepseek-v4-1-flash-1214'],
  ['deepseek/deepseek-v4-flash-0731-fast', 'venice/deepseek-v4-1-flash-1214'],
  ['deepseek/deepseek-v4-pro', 'venice/deepseek-v4-pro-0813'],
  ['deepseek-v4-pro', 'venice/deepseek-v4-pro-0813'],
  ['venice/deepseek-v4-pro', 'venice/deepseek-v4-pro-0813'],
  [
    'venice/nvidia-nemotron-3-ultra-550b-a55b',
    'venice/nvidia-nemotron-3-5-super-vl-120b-a12b',
  ],
  ['nvidia-nemotron-3-ultra-550b-a55b', 'venice/nvidia-nemotron-3-5-super-vl-120b-a12b'],
]);

const aliases = new Set([
  'deepseek/deepseek-v4.1-flash',
  'deepseek-ai/deepseek-v4.1-flash',
  'deepseek/deepseek-v4-flash-0731',
  'deepseek-v4-flash-0731',
  'venice/deepseek-v4-flash-0731',
  'deepseek-v4-1-flash',
  'venice/deepseek-v4-1-flash',
  'deepseek-v4-1-flash-1214',
]);

// Only call at hosted selection boundaries. Never translate BYOK or historical usage.
export function hostedFlash(value: string): string {
  const raw = value.trim();
  const prefix = getLegacyHostedProxyProviderPrefix();
  const id = (raw.startsWith(prefix) ? raw.slice(prefix.length) : raw).toLowerCase();
  const replacement = retirements.get(id);
  if (replacement) return replacement;
  return aliases.has(id) || id === FLASH_1214 ? FLASH_1214 : value;
}
