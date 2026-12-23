import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  agentWorkspaceHref,
  requestedOwnedAgentId,
} from '@/lib/agent-workspace';
import { DASHBOARD_WORKSPACE_ROUTES } from '@/lib/dashboard-overview';

describe('agent workspace discovery', () => {
  it('keeps the all-agents dashboard as the primary workspace route', () => {
    expect(DASHBOARD_WORKSPACE_ROUTES).toEqual([
      { key: 'agents', href: '/dashboard/agents' },
      { key: 'automations', href: '/dashboard/automations' },
    ]);

    const source = readFileSync(
      resolve(process.cwd(), 'app/[locale]/dashboard/page.tsx'),
      'utf8',
    );
    expect(source).toContain("redirect('/dashboard/agents')");
  });

  it('builds agent-scoped workflow links without dropping extra context', () => {
    expect(agentWorkspaceHref('/dashboard/missions', 'agent-1')).toBe(
      '/dashboard/missions?agent=agent-1',
    );
    expect(agentWorkspaceHref('/dashboard/missions', 'agent-1', { create: '1' })).toBe(
      '/dashboard/missions?create=1&agent=agent-1',
    );
  });

  it('accepts agent context only for agents owned by the current user', () => {
    const agents = [{ id: 'agent-1' }, { id: 'agent-2' }];
    expect(requestedOwnedAgentId('?agent=agent-2', agents)).toBe('agent-2');
    expect(requestedOwnedAgentId('?agent=missing', agents)).toBeNull();
    expect(requestedOwnedAgentId('', agents)).toBeNull();
  });

  it('surfaces contextual workflows inside the all-agents and agent dashboards', () => {
    const agentsPage = readFileSync(
      resolve(process.cwd(), 'app/[locale]/dashboard/agents/page.tsx'),
      'utf8',
    );
    const dashboardTab = readFileSync(
      resolve(process.cwd(), 'components/agents/dashboard/DashboardTab.tsx'),
      'utf8',
    );
    const agentPage = readFileSync(
      resolve(process.cwd(), 'components/agents/AgentWorkspace.tsx'),
      'utf8',
    );

    expect(agentsPage).toContain('/dashboard/missions');
    expect(dashboardTab).toContain('AgentOperationsCard');
    expect(agentPage).toContain('/dashboard/missions');
    expect(agentsPage).toContain("agentWorkspaceHref('/dashboard/approvals', selectedAgent.id)");
    expect(agentsPage).toContain("agentWorkspaceHref('/dashboard/missions', selectedAgent.id)");
  });

  it('consumes and preserves agent context in Mission Control', () => {
    const missionsPage = readFileSync(
      resolve(process.cwd(), 'app/[locale]/dashboard/missions/page.tsx'),
      'utf8',
    );
    expect(missionsPage).toContain("['agent','task','create','handoff']");
    expect(missionsPage).toContain("tab=chat");
    expect(missionsPage).toContain("inbox:'tasks'");
    const chat=readFileSync(resolve(process.cwd(),'components/workspace/ChatActivity.tsx'),'utf8');
    expect(chat).toContain('api.getInboxSummary(scope)');
    expect(chat).toContain("initialTask={q.get('task')||undefined}");
  });

  it('uses server summary totals in the agent Mission Control card', () => {
    const card = readFileSync(
      resolve(process.cwd(), 'components/agents/dashboard/cards/AgentOperationsCard.tsx'),
      'utf8',
    );

    expect(card).toContain('active: model.summary.active');
    expect(card).toContain('approval: model.summary.awaitingApproval');
    expect(card).not.toContain("tasks.filter((task) => task.status");
  });
});
