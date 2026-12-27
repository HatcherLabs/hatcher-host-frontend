// @vitest-environment jsdom
import React, { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useAgentConfig } from '@/hooks/useAgentConfig';
import { api, type Agent } from '@/lib/api';
vi.mock('@/lib/api', () => ({ api: { updateAgent: vi.fn() } }));
let root: Root;
let host: HTMLDivElement;
let config: ReturnType<typeof useAgentConfig>;
const setAgent = vi.fn();
const agent = { id: 'agent-1', name: 'Test Agent', description: '', status: 'active', framework: 'hermes', config: { provider: 'openrouter', model: 'old-model', systemPrompt: 'Keep my identity', skills: ['my-skill'] } } as unknown as Agent;
function Harness({ current = agent }: { current?: Agent }) { config = useAgentConfig(current, current.id, setAgent); return null; }
beforeEach(async () => { vi.clearAllMocks(); Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true }); host = document.createElement('div'); root = createRoot(host); await act(async () => root.render(<Harness />)); });
afterEach(async () => { await act(async () => root.unmount()); });
describe('chat model persistence', () => {
  it('saves only model settings and exposes restart state without saving draft identity changes', async () => {
    await act(async () => config.setConfigSystemPrompt('Unsaved draft'));
    vi.mocked(api.updateAgent).mockResolvedValue({ success: true, data: { ...agent, restarting: true } } as never);
    await act(async () => config.switchChatModel('new-model'));
    expect(api.updateAgent).toHaveBeenCalledExactlyOnceWith('agent-1', {
      config: { provider: 'openrouter', model: 'new-model', byok: null, settings: { model: 'new-model', modelProvider: 'openrouter' } },
      commitMessage: 'Switch model from chat',
    });
    expect(setAgent).toHaveBeenCalledWith(expect.objectContaining({ status: 'starting' }));
    expect(config.saving).toBe(false);
  });
  it('keeps the old agent on failure and clears the busy state', async () => {
    vi.mocked(api.updateAgent).mockResolvedValue({ success: false, error: 'Save failed' } as never);
    await act(async () => { await expect(config.switchChatModel('new-model')).rejects.toThrow('Save failed'); });
    expect(setAgent).not.toHaveBeenCalled(); expect(config.saving).toBe(false);
  });
  it('does not overwrite BYOK credentials', async () => {
    await act(async () => root.render(<Harness current={{ ...agent, config: { provider: 'anthropic', model: 'byok-model' } } as Agent} />));
    await expect(config.switchChatModel('new-model')).rejects.toThrow('own provider');
    expect(api.updateAgent).not.toHaveBeenCalled();
  });
  it('requires a fresh key when changing a saved custom endpoint', async () => {
    const current = { ...agent, config: { provider: 'custom', model: 'first', byok: {
      provider: 'custom', model: 'first', apiKey: '***', baseUrl: 'https://first.example/v1',
    } } } as unknown as Agent;
    await act(async () => root.render(<Harness current={current} />));
    expect(config.byokBaseUrl).toBe('https://first.example/v1');
    await act(async () => config.setByokBaseUrl('https://second.example/v1'));
    await act(async () => { expect(await config.saveConfig()).toBe(false); });
    expect(api.updateAgent).not.toHaveBeenCalled();
    await act(async () => config.setByokKeyInput('new-provider-key'));
    vi.mocked(api.updateAgent).mockResolvedValue({ success: true, data: current });
    await act(async () => { expect(await config.saveConfig()).toBe(true); });
    expect(api.updateAgent).toHaveBeenCalledWith(agent.id, expect.objectContaining({ config: expect.objectContaining({
      byok: { provider: 'custom', model: 'first', apiKey: 'new-provider-key', baseUrl: 'https://second.example/v1' },
    }) }));
  });
});
describe('Hatcher Markets Devnet', () => {
  it('pins the endpoint and free model and restores the named provider', async () => {
    const key = 'hm_live_' + 't'.repeat(43);
    await act(async () => {
      config.setConfigProvider('hatcher-markets');
      config.setConfigModel('other');
      config.setByokBaseUrl('https://other.example/v1');
      config.setByokKeyInput(key);
    });
    const byok = { provider: 'custom', model: 'openrouter/free', apiKey: key, baseUrl: 'https://hatcher.markets/openai/v1' };
    const current = { ...agent, config: { provider: 'custom', model: byok.model, byok: { ...byok, apiKey: '***' } } } as unknown as Agent;
    vi.mocked(api.updateAgent).mockResolvedValue({ success: true, data: current });
    await act(async () => { expect(await config.saveConfig()).toBe(true); });
    expect(api.updateAgent).toHaveBeenCalledWith(agent.id, expect.objectContaining({ config: expect.objectContaining({ provider: 'custom', model: byok.model, byok }) }));
    await act(async () => root.render(<Harness current={current} />));
    expect(config.configProvider).toBe('hatcher-markets');
    expect(config.hasApiKey).toBe(true);
  });
  it('does not send an unrelated provider key to Markets', async () => {
    await act(async () => { config.setConfigProvider('hatcher-markets'); config.setByokKeyInput('different'); });
    await act(async () => { expect(await config.saveConfig()).toBe(false); });
    expect(api.updateAgent).not.toHaveBeenCalled();
  });
});
