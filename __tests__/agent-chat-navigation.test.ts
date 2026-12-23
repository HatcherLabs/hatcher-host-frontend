import {readFileSync} from 'node:fs';
import {expect,it} from 'vitest';
it('groups agent tools without exposing a second schedule or outbound webhook menu',()=>{
 const nav=readFileSync('components/agents/AgentWorkspaceTabs.tsx','utf8');
 expect(nav).toContain('["chat", "files", "knowledge", "wallet"]');
 expect(nav).toContain('["integrations","mail","connectors","plugins","agentpit"]');
 expect(readFileSync('components/agents/tabs/IntegrationsTab.tsx','utf8')).not.toContain('OutboundWebhookSection');
 expect(readFileSync('app/[locale]/dashboard/automations/page.tsx','utf8')).toContain('tab=schedules&view=advanced');
});
