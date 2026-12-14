import { describe, expect, it } from 'vitest';
import { HOSTED_MODELS } from '@/lib/hosted-model-catalog';
import { mergeHostedModelsWithLiveCatalog, parseModelPricingPayload, providersForHostedModels } from '@/lib/model-pricing';

describe('live model catalog', () => {
  it('keeps small-context models available only for compatible frameworks', () => {
    const payload = { models: [{ id: 'lab/small', providers: ['venice'], context_length: 32000, pricing: null }], fetchedAt: '', billingNote: '' };
    expect(mergeHostedModelsWithLiveCatalog([], payload, 'hermes')).toHaveLength(0);
    expect(mergeHostedModelsWithLiveCatalog([], payload, 'openclaw')).toHaveLength(1);
  });
  it('adds unknown providers and models without a code release and removes withdrawn choices', () => {
    const payload = parseModelPricingPayload({ models: [{
      id: 'newlab/new-model', name: 'New model', owned_by: 'newlab', context_length: 256000,
      pricing: null, providers: ['venice'],
    }], fetchedAt: '', billingNote: '' });
    if (!payload) throw new Error('Invalid catalog fixture');
    const models = mergeHostedModelsWithLiveCatalog(HOSTED_MODELS, payload);
    expect(mergeHostedModelsWithLiveCatalog([], { ...payload, models: payload.models.map(m => ({ ...m, providers: ['openrouter'] })) })).toHaveLength(0);
    expect(models).toHaveLength(1);
    expect(models[0]).toMatchObject({ id: 'newlab/new-model', name: 'New model', providerKey: 'newlab', context: '256K', routes: ['venice'] });
    expect(providersForHostedModels(models).some((provider) => provider.key === 'newlab')).toBe(true);
  });
  it('withholds unverified models before the first successful fetch', () => {
    expect(mergeHostedModelsWithLiveCatalog(HOSTED_MODELS, null)).toEqual(HOSTED_MODELS.filter(model => model.providerKey === 'compute'));
  });
  it('does not advertise retired integrations from a stale server response', () => {
    const models = mergeHostedModelsWithLiveCatalog([], { models: [{ id: 'virtuals/old', pricing: null }], fetchedAt: '', billingNote: '' });
    expect(models).toEqual([]);
  });
});
