// @vitest-environment jsdom
import { expect, it } from 'vitest';
import { normalizeHostedModelForUi } from '@/lib/hosted-model-catalog';
import { MODEL_PRESETS_STORAGE_KEY, readModelPresets } from '@/lib/model-presets';
import { DEFAULT_CHAT_MODEL } from '@/lib/direct-chat';

it.each(['deepseek/deepseek-v4.1-flash', 'deepseek/deepseek-v4-flash-0731'])(
  'migrates only hosted presets for %s',
  (model) => {
    expect(normalizeHostedModelForUi('venice/deepseek-v4-1-flash-1017-ultrafast')).toBe(
      'venice/deepseek-v4-1-flash-1017-ultrafast',
    );
    const base = { name: 'test', provider: 'openrouter', model, favorite: true };
    const presets = [
      { ...base, id: 'a' },
      { ...base, id: 'b', useCustomModel: true },
      { ...base, id: 'c', provider: 'custom' },
      { ...base, id: 'd', customModelInput: model },
    ];
    localStorage.setItem(MODEL_PRESETS_STORAGE_KEY, JSON.stringify(presets));
    expect(DEFAULT_CHAT_MODEL).toBe('venice/deepseek-v4-1-flash-1214');
    expect(normalizeHostedModelForUi(model)).toBe(DEFAULT_CHAT_MODEL);
    expect(readModelPresets().map((p) => p.model)).toEqual([
      DEFAULT_CHAT_MODEL,
      model,
      model,
      model,
    ]);
    expect(JSON.parse(localStorage.getItem(MODEL_PRESETS_STORAGE_KEY)!)).toEqual([
      { ...presets[0], model: DEFAULT_CHAT_MODEL },
      ...presets.slice(1),
    ]);
  },
);

it.each([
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
])('redirects hosted %s to %s', (model, expected) => {
  expect(normalizeHostedModelForUi(model)).toBe(expected);
});
