import { getLegacyHostedProxyProviderPrefix } from './legacy-hosted-model';

export const FLASH_1214 = 'venice/deepseek-v4-1-flash-1214';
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
  return aliases.has(id) || id === FLASH_1214 ? FLASH_1214 : value;
}
