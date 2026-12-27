'use client';

import { useState, useEffect, useCallback } from 'react';
import { api } from '@/lib/api';
import type { Agent } from '@/lib/api';
import { getLegacyHostedProxyProviderPrefix } from '@/lib/legacy-hosted-model';
import { MARKETS, isMarketsConfig } from '@/lib/markets-provider';
import { getBYOKProvider } from '@hatcher/shared';

export const HOSTED_PROVIDER = 'openrouter';
export const DEFAULT_PUBLIC_CHAT_DAILY_AI_CREDIT_CAP = 1000;
const MAX_PUBLIC_CHAT_DAILY_AI_CREDIT_CAP = 100_000;
const HOSTED_PROXY_PROVIDER_PREFIX = getLegacyHostedProxyProviderPrefix();
const HOSTED_MODEL_ALIASES = new Map<string, string>([
  ['meta-llama/llama-4-scout-17b-16e-instruct', 'qwen/qwen3.6-35b-a3b'],
  ['qwen/qwen3-32b', 'qwen/qwen3.6-35b-a3b'],
  ['qwen/qwen3-235b-a22b-2507', 'qwen/qwen3.6-35b-a3b'],
]);

type CustomModelState = {
  useCustomModel: boolean;
  customModelInput: string;
};

type LoadedModelConfig = {
  provider: string;
  model: string;
};

type LoadedPublicChatConfig = {
  isPublic: boolean;
  publicChatEnabled: boolean;
  publicChatDailyAiCreditCap: number;
};

type PublicChatPatch = {
  isPublic: boolean;
  publicChat: {
    enabled: boolean;
    dailyAiCreditCap: number;
  };
};

export function normalizeConfigProvider(provider: string | null | undefined): string {
  return (provider || HOSTED_PROVIDER).toLowerCase();
}

function normalizePublicChatCap(value: unknown): number {
  const raw = typeof value === 'number'
    ? value
    : typeof value === 'string' && value.trim()
      ? Number(value)
      : DEFAULT_PUBLIC_CHAT_DAILY_AI_CREDIT_CAP;
  const integer = Math.floor(Number.isFinite(raw) ? raw : DEFAULT_PUBLIC_CHAT_DAILY_AI_CREDIT_CAP);
  return Math.max(0, Math.min(integer, MAX_PUBLIC_CHAT_DAILY_AI_CREDIT_CAP));
}

export function resolveLoadedPublicChatConfig(
  agent: Pick<Agent, 'isPublic' | 'config'> | null | undefined,
): LoadedPublicChatConfig {
  const config = agent?.config ?? {};
  const publicChat = (config as Record<string, unknown>).publicChat as Record<string, unknown> | undefined;
  const publicChatEnabled = publicChat?.enabled === true;
  return {
    isPublic: agent?.isPublic === true,
    publicChatEnabled,
    publicChatDailyAiCreditCap: publicChatEnabled
      ? normalizePublicChatCap(publicChat?.dailyAiCreditCap)
      : DEFAULT_PUBLIC_CHAT_DAILY_AI_CREDIT_CAP,
  };
}

export function buildPublicChatUpdatePatch(params: {
  isPublic: boolean;
  publicChatEnabled: boolean;
  publicChatDailyAiCreditCap: number;
}): PublicChatPatch {
  const dailyAiCreditCap = normalizePublicChatCap(params.publicChatDailyAiCreditCap);
  const enabled = params.publicChatEnabled && dailyAiCreditCap > 0;
  return {
    isPublic: enabled ? true : params.isPublic,
    publicChat: {
      enabled,
      dailyAiCreditCap,
    },
  };
}

export function resolveLoadedModelConfig(config: Record<string, unknown>): LoadedModelConfig {
  const settings = config.settings as Record<string, unknown> | null | undefined;
  const topLevelModel = typeof config.model === 'string' ? config.model : '';
  const settingsModel = typeof settings?.model === 'string' ? settings.model : '';
  const topLevelProvider = typeof config.provider === 'string' ? config.provider : '';
  const settingsProvider = typeof settings?.modelProvider === 'string' ? settings.modelProvider : '';

  const provider = normalizeConfigProvider(topLevelProvider || settingsProvider || HOSTED_PROVIDER);
  const model = topLevelModel || settingsModel;
  return { provider: isMarketsConfig(provider, model, config.byok) ? MARKETS.key : provider, model };
}

export function resolveInitialCustomModelState(
  loadedProvider: string | null | undefined,
  loadedModel: string,
): CustomModelState {
  const normalizedProvider = normalizeConfigProvider(loadedProvider);
  if (!loadedModel || normalizedProvider === HOSTED_PROVIDER) {
    return { useCustomModel: false, customModelInput: '' };
  }

  const providerMeta = getBYOKProvider(normalizedProvider);
  const isKnownProviderModel = providerMeta?.models.some((m) => m.id === loadedModel) ?? false;
  if (providerMeta && !isKnownProviderModel) {
    return { useCustomModel: true, customModelInput: loadedModel };
  }

  return { useCustomModel: false, customModelInput: '' };
}

export function resolveSavedModel(options: {
  configProvider: string;
  configModel: string;
  useCustomModel: boolean;
  customModelInput: string;
}): string | undefined {
  const selectedModel = normalizeConfigProvider(options.configProvider) === HOSTED_PROVIDER
    ? options.configModel
    : options.useCustomModel
      ? options.customModelInput
      : options.configModel;
  let trimmedModel = selectedModel.trim();
  if (normalizeConfigProvider(options.configProvider) === HOSTED_PROVIDER) {
    if (trimmedModel.startsWith(HOSTED_PROXY_PROVIDER_PREFIX)) {
      trimmedModel = trimmedModel.slice(HOSTED_PROXY_PROVIDER_PREFIX.length);
    }
    trimmedModel = HOSTED_MODEL_ALIASES.get(trimmedModel) ?? trimmedModel;
  }
  return trimmedModel || undefined;
}

export function useAgentConfig(
  agent: Agent | null,
  id: string,
  setAgent: (agent: Agent) => void,
) {
  const [configName, setConfigName] = useState('');
  const [configDesc, setConfigDesc] = useState('');
  const [configBio, setConfigBio] = useState('');
  const [configLore, setConfigLore] = useState('');
  const [configTopics, setConfigTopics] = useState('');
  const [configStyle, setConfigStyle] = useState('');
  const [configAdjectives, setConfigAdjectives] = useState('');
  const [configSystemPrompt, setConfigSystemPrompt] = useState('');
  const [configSkills, setConfigSkills] = useState('');
  const [configModel, setConfigModel] = useState('');
  const [configProvider, setConfigProvider] = useState(HOSTED_PROVIDER);
  const [customModelInput, setCustomModelInput] = useState('');
  const [useCustomModel, setUseCustomModel] = useState(false);
  const [byokBaseUrl, setByokBaseUrl] = useState('');
  const [byokKeyInput, setByokKeyInput] = useState('');
  const [showByokKey, setShowByokKey] = useState(false);
  const [configIsPublic, setConfigIsPublic] = useState(false);
  const [configPublicChatEnabled, setConfigPublicChatEnabled] = useState(false);
  const [configPublicChatDailyAiCreditCap, setConfigPublicChatDailyAiCreditCap] = useState(
    DEFAULT_PUBLIC_CHAT_DAILY_AI_CREDIT_CAP,
  );
  const [saving, setSaving] = useState(false);
  const [saveMsg, setSaveMsg] = useState<string | null>(null);

  // Initialize config state from agent data
  useEffect(() => {
    if (!agent) return;
    setConfigName(agent.name);
    setConfigDesc(agent.description ?? '');
    const char = agent.config ?? {};
    setConfigBio((char as Record<string, unknown>).bio as string ?? '');
    setConfigLore(Array.isArray((char as Record<string, unknown>).lore) ? ((char as Record<string, unknown>).lore as string[]).join('\n') : '');
    setConfigTopics(Array.isArray((char as Record<string, unknown>).topics) ? ((char as Record<string, unknown>).topics as string[]).join(', ') : '');
    setConfigAdjectives(Array.isArray((char as Record<string, unknown>).adjectives) ? ((char as Record<string, unknown>).adjectives as string[]).join(', ') : '');
    const styleObj = (char as Record<string, unknown>).style as Record<string, string[]> | undefined;
    setConfigStyle(
      styleObj?.all?.length ? styleObj.all.join('\n')
        : styleObj?.chat?.length ? styleObj.chat.join('\n')
        : ''
    );
    setConfigSystemPrompt((char as Record<string, unknown>).systemPrompt as string ?? '');
    setConfigSkills(Array.isArray((char as Record<string, unknown>).skills) ? ((char as Record<string, unknown>).skills as string[]).join(', ') : '');
    const { provider: normalizedProvider, model: loadedModel } = resolveLoadedModelConfig(char as Record<string, unknown>);
    const byok = (char as Record<string, unknown>).byok as { baseUrl?: string } | undefined;
    setByokBaseUrl(byok?.baseUrl ?? '');
    setConfigModel(loadedModel);
    setConfigProvider(normalizedProvider);
    const customState = resolveInitialCustomModelState(normalizedProvider, loadedModel);
    setUseCustomModel(customState.useCustomModel);
    setCustomModelInput(customState.customModelInput);
    const publicChatConfig = resolveLoadedPublicChatConfig(agent);
    setConfigIsPublic(publicChatConfig.isPublic);
    setConfigPublicChatEnabled(publicChatConfig.publicChatEnabled);
    setConfigPublicChatDailyAiCreditCap(publicChatConfig.publicChatDailyAiCreditCap);
  }, [agent]);

  const hasApiKey = (() => {
    const char = agent?.config ?? {};
    const byok = (char as Record<string, unknown>).byok as Record<string, unknown> | undefined;
    if (configProvider === MARKETS.key) return isMarketsConfig('custom', MARKETS.models[0].id, byok) && Boolean(byok?.apiKey);
    if (configProvider === 'custom' || byok?.provider === 'custom') {
      return byok?.provider === configProvider && byok?.baseUrl === byokBaseUrl.trim() && Boolean(byok?.apiKey);
    }
    if (byok?.provider && byok.provider !== configProvider) return false;
    if (typeof byok?.apiKey === 'string' && byok.apiKey.length > 0) return true;
    const secrets = (char as Record<string, unknown>).secrets as Record<string, unknown> | undefined;
    return !!(secrets && Object.keys(secrets).length > 0);
  })();

  /** Returns true when the update was persisted — callers may chain
   *  follow-up actions (e.g. IronClaw live model switch) on success. */
  const saveConfig = useCallback(async (commitMessage?: string): Promise<boolean> => {
    if (!agent) return false;
    const trimmedName = configName.trim() || agent.name;
    if (trimmedName.length < 3 || trimmedName.length > 50) {
      setSaveMsg('Error: Agent name must be 3-50 characters');
      return false;
    }
    if (!/^[a-zA-Z0-9 \-]+$/.test(trimmedName)) {
      setSaveMsg('Error: Name can only contain letters, numbers, spaces, and hyphens');
      return false;
    }
    const markets = configProvider === MARKETS.key;
    const normalizedProvider = markets ? 'custom' : normalizeConfigProvider(configProvider);
    if (markets && byokKeyInput.trim() && !/^hm_live_[A-Za-z0-9_-]{32,100}$/.test(byokKeyInput.trim())) {
      setSaveMsg('Error: Enter a Markets project key from USDC payments.');
      return false;
    }
    const isHostedProvider = normalizedProvider === HOSTED_PROVIDER;
    if (!isHostedProvider) {
      const hasExistingKey = hasApiKey;
      const hasNewKey = byokKeyInput.trim().length > 0;
      if (!hasExistingKey && !hasNewKey) {
        const providerName = getBYOKProvider(configProvider)?.name ?? configProvider;
        setSaveMsg(`Error: API key is required for ${providerName}. Enter your key or switch back to Hatcher-hosted models.`);
        return false;
      }
    }
    if (!markets && normalizedProvider === 'custom' && (!byokBaseUrl.trim() || !(useCustomModel ? customModelInput : configModel).trim())) {
      setSaveMsg('Error: Enter a public HTTPS Base URL and provider model ID.');
      return false;
    }
    setSaving(true);
    setSaveMsg(null);
    const updateData: Record<string, unknown> = {
      name: trimmedName,
      description: configDesc.trim() || undefined,
      ...(commitMessage?.trim() ? { commitMessage: commitMessage.trim() } : {}),
    };
    const publicChatPatch = buildPublicChatUpdatePatch({
      isPublic: configIsPublic,
      publicChatEnabled: isHostedProvider && configPublicChatEnabled,
      publicChatDailyAiCreditCap: configPublicChatDailyAiCreditCap,
    });
    updateData.isPublic = publicChatPatch.isPublic;
    const savedModel = markets ? MARKETS.models[0].id : resolveSavedModel({
      configProvider: normalizedProvider,
      configModel,
      useCustomModel,
      customModelInput,
    });
    updateData.config = {
      systemPrompt: configSystemPrompt,
      skills: configSkills.split(',').map((s) => s.trim()).filter(Boolean),
      settings: null,
      model: savedModel,
      provider: normalizedProvider || undefined,
      publicChat: publicChatPatch.publicChat,
      ...(isHostedProvider ? { byok: null } : {}),
      ...(!isHostedProvider && (byokKeyInput.trim() || normalizedProvider === 'custom') ? {
        byok: {
          provider: normalizedProvider,
          ...(byokKeyInput.trim() ? { apiKey: byokKeyInput.trim() } : {}),
          ...(normalizedProvider === 'custom' ? { baseUrl: markets ? MARKETS.defaultBaseUrl : byokBaseUrl.trim() } : {}),
          model: savedModel,
        },
      } : {}),
    };
    const res = await api.updateAgent(id, updateData as Parameters<typeof api.updateAgent>[1]);
    setSaving(false);
    if (res.success) {
      setAgent(res.data);
      setByokKeyInput('');
      const restartNote = (res.data as unknown as Record<string, unknown>)?.restarted
        ? ' — container restarting with new config'
        : '';
      setSaveMsg(`Configuration saved successfully${restartNote}`);
      setTimeout(() => setSaveMsg(null), 5000);
      return true;
    }
    setSaveMsg('Error: ' + res.error);
    return false;
  }, [agent, id, setAgent, configName, configDesc, configSystemPrompt, configSkills, configModel, configProvider,
    useCustomModel, customModelInput, byokKeyInput, byokBaseUrl, hasApiKey,
    configIsPublic, configPublicChatEnabled, configPublicChatDailyAiCreditCap]);

  // A chat model switch persists only model fields, never unsaved Config form edits.
  const switchChatModel = useCallback(async (model: string): Promise<void> => {
    if (!agent || saving) throw new Error('Please wait for the current update.');
    const saved = resolveLoadedModelConfig(agent.config as Record<string, unknown>);
    if (saved.provider !== HOSTED_PROVIDER) throw new Error('Manage your own provider in Model & Provider settings.');
    setSaving(true);
    try {
      const response = await api.updateAgent(id, {
        config: { provider: HOSTED_PROVIDER, model, byok: null,
          settings: { model, modelProvider: HOSTED_PROVIDER } },
        commitMessage: 'Switch model from chat',
      });
      if (!response.success) throw new Error(response.error || 'Could not switch model.');
      const restarting = (response.data as unknown as { restarting?: boolean }).restarting;
      setAgent(restarting ? { ...response.data, status: 'starting' } : response.data);
    } finally { setSaving(false); }
  }, [agent, id, saving, setAgent]);
  return {
    switchChatModel,
    configName, setConfigName,
    configDesc, setConfigDesc,
    configBio, setConfigBio,
    configLore, setConfigLore,
    configTopics, setConfigTopics,
    configStyle, setConfigStyle,
    configAdjectives, setConfigAdjectives,
    configSystemPrompt, setConfigSystemPrompt,
    configSkills, setConfigSkills,
    configModel, setConfigModel,
    configProvider, setConfigProvider,
    customModelInput, setCustomModelInput,
    useCustomModel, setUseCustomModel,
    byokBaseUrl, setByokBaseUrl, byokKeyInput, setByokKeyInput,
    showByokKey, setShowByokKey,
    configIsPublic, setConfigIsPublic,
    configPublicChatEnabled, setConfigPublicChatEnabled,
    configPublicChatDailyAiCreditCap, setConfigPublicChatDailyAiCreditCap,
    saving,
    saveMsg, setSaveMsg,
    saveConfig,
    hasApiKey,
  };
}
