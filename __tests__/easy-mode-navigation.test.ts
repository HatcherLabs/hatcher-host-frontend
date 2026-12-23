import { expect, it } from 'vitest';
import { buildAgentNavigationTabs } from '@/components/agents/navigationModel';

it.each(['openclaw', 'hermes', 'ironclaw'] as const)('keeps chat and configuration in easy mode for %s', framework => {
  const tabs = buildAgentNavigationTabs(framework, id => id, 'easy').map(tab => tab.id);
  expect(tabs).toEqual(expect.arrayContaining(['chat', 'config', 'plugins']));
  expect(tabs).not.toContain('terminal');
});
