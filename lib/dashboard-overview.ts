export const DASHBOARD_WORKSPACE_ROUTES = [
  { key: 'agents', href: '/dashboard/agents' },
  { key: 'automations', href: '/dashboard/automations' },
] as const;

export type DashboardWorkspaceKey = (typeof DASHBOARD_WORKSPACE_ROUTES)[number]['key'];

export function isDashboardWorkspaceRouteActive(
  pathname: string,
  key: DashboardWorkspaceKey,
): boolean {
  const normalized = pathname.length > 1 ? pathname.replace(/\/$/, '') : pathname;
  if (key === 'agents') {
    return normalized === '/dashboard' ||
      normalized === '/dashboard/agents' ||
      normalized.startsWith('/dashboard/agents/') ||
      normalized.startsWith('/dashboard/agent/');
  }
  if (key === 'automations') {
    return normalized === '/dashboard/automations' || normalized.startsWith('/dashboard/automations/');
  }
  return false;
}
