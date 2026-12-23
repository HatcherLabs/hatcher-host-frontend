'use client';

import { visiblePoll } from '@/lib/visible-poll';
import { invalidateApprovalBadge } from '@/lib/approval-badge';
import { HermesApprovals, useHermesApprovals } from '@/components/agents/HermesApprovals';

import { useCallback, useEffect, useState } from 'react';

import {
  Check,
  Clock3,
  KeyRound,
  Loader2,
  RefreshCw,
  Save,
  ShieldCheck,
  ShieldX,
  ShoppingBag,
  Trash2,
} from 'lucide-react';
import { Link } from '@/i18n/routing';
import { mediaPermissions, operatorMediaScope } from '@/lib/operator-media';
import type { OperatorMediaRules } from '@/lib/api/types';
import { api } from '@/lib/api';
import type { Agent, AutomationPolicy, CommerceActionInboxResponse, CommerceActionRequest, CommerceAgentSettings, McpActionGrant, McpActionInboxResponse, McpActionRequest, McpActionStatus, OperatorActionInboxResponse, OperatorActionRequest } from '@/lib/api';
import { useAuth } from '@/lib/auth-context';
import { commerceActionLabel, commerceActionNeedsReconciliation } from '@/lib/commerce-approvals';
import styles from './approvals.module.css';

const FILTERS: Array<{ value: 'all' | McpActionStatus; label: string }> = [
  { value: 'all', label: 'All activity' },
  { value: 'pending', label: 'Pending' },
  { value: 'executed', label: 'Executed' },
  { value: 'failed', label: 'Failed' },
  { value: 'rejected', label: 'Rejected' },
];

const EMPTY_INBOX: McpActionInboxResponse = {
  actions: [],
  grants: [],
  summary: { pending: 0, activeGrants: 0 },
};

const EMPTY_OPERATOR_INBOX: OperatorActionInboxResponse = { actions: [], summary: { pending: 0 } };
const EMPTY_COMMERCE_INBOX: CommerceActionInboxResponse = { actions: [], summary: { pending: 0 } };
const DEFAULT_POLICY: AutomationPolicy = {
  id: null,
  userId: '',
  executionMode: 'draft_first',
  maxAiCreditsPerRun: null,
  defaultMaxRuntimeSeconds: 900,
  outboundMcpMode: 'ask',
  operatorMode: 'ask',
  createdAt: null,
  updatedAt: null,
};

function formatDate(value: string | null | undefined): string {
  if (!value) return '-';
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? '-'
    : new Intl.DateTimeFormat(undefined, {
        month: 'short',
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      }).format(date);
}

function ActionRow({
  action,
  busy,
  onApprove,
  onReject,
}: {
  action: McpActionRequest;
  busy: string | null;
  onApprove: (action: McpActionRequest, scope: 'once' | 'tool') => void;
  onReject: (action: McpActionRequest) => void;
}) {
  const pending = action.status === 'pending';
  const preview = JSON.stringify(action.argumentsPreview, null, 2);
  return (
    <article className={styles.actionRow} data-status={action.status}>
      <div className={styles.actionIdentity}>
        <div className={styles.statusIcon} aria-hidden>
          {pending ? <Clock3 size={15} /> : action.status === 'executed' ? <Check size={15} /> : <ShieldX size={15} />}
        </div>
        <div className={styles.actionMain}>
          <div className={styles.actionTitleLine}>
            <strong>{action.tool}</strong>
            <span className={styles.status} data-status={action.status}>{action.status.replace('_', ' ')}</span>
          </div>
          <p>{action.agent.name} · {action.connector.name}</p>
          <span className={styles.time}>{formatDate(action.createdAt)}</span>
        </div>
      </div>

      <details className={styles.payload}>
        <summary>Argument preview</summary>
        <pre>{preview}</pre>
        <small>Secret-like fields are redacted. Approval is bound to the exact original payload hash.</small>
      </details>

      {action.failureMessage && <p className={styles.failure}>{action.failureMessage}</p>}

      {pending && (
        <div className={styles.actions}>
          <button
            type="button"
            onClick={() => onApprove(action, 'once')}
            disabled={busy !== null}
            className={styles.primaryButton}
          >
            {busy === `${action.id}:once` ? <Loader2 size={14} className={styles.spin} /> : <Check size={14} />}
            Approve once
          </button>
          <button
            type="button"
            onClick={() => onApprove(action, 'tool')}
            disabled={busy !== null}
            className={styles.secondaryButton}
            title="Allow this tool for this agent and connector for 24 hours"
          >
            {busy === `${action.id}:tool` ? <Loader2 size={14} className={styles.spin} /> : <KeyRound size={14} />}
            Trust tool · 24h
          </button>
          <button
            type="button"
            onClick={() => onReject(action)}
            disabled={busy !== null}
            className={styles.rejectButton}
          >
            {busy === `${action.id}:reject` ? <Loader2 size={14} className={styles.spin} /> : <ShieldX size={14} />}
            Reject
          </button>
        </div>
      )}
    </article>
  );
}

function GrantRow({ grant, busy, onRevoke }: {
  grant: McpActionGrant;
  busy: string | null;
  onRevoke: (grant: McpActionGrant) => void;
}) {
  return (
    <div className={styles.grantRow}>
      <KeyRound size={15} aria-hidden />
      <div>
        <strong>{grant.tool}</strong>
        <p>{grant.agent.name} · {grant.connector.name}</p>
      </div>
      <span>Expires {formatDate(grant.expiresAt)}</span>
      <button
        type="button"
        onClick={() => onRevoke(grant)}
        disabled={busy !== null}
        title="Revoke grant"
        aria-label={`Revoke ${grant.tool} grant`}
      >
        {busy === `grant:${grant.id}` ? <Loader2 size={14} className={styles.spin} /> : <Trash2 size={14} />}
      </button>
    </div>
  );
}

function OperatorActionRow({ action, busy, onApprove, onAlways, onReject }: {
  action: OperatorActionRequest;
  busy: string | null;
  onApprove: (action: OperatorActionRequest) => void;
  onAlways: (rules: OperatorMediaRules) => void;
  onReject: (action: OperatorActionRequest) => void;
}) {
  const [remember, setRemember] = useState(false);
  const [max, setMax] = useState('');
  const [daily, setDaily] = useState('');
  const [onlyThisModel, setOnlyThisModel] = useState(false);
  const preview = action.argumentsPreview as { kind?: string; model?: string } | null;
  const scope = operatorMediaScope(action.tool, preview?.kind);
  const permission = scope && mediaPermissions[scope];
  const model = typeof preview?.model === 'string' && preview.model.startsWith('venice/') ? preview.model : null;
  const valid = [max, daily].every(v => v === '' || (/^[1-9][0-9]*$/.test(v) && Number(v) <= 1000000000));
  const pending = action.status === 'pending';
  const [payload, setPayload] = useState<string | null>(null);
  const [payloadError, setPayloadError] = useState<string | null>(null);
  const [loadingPayload, setLoadingPayload] = useState(false);
  const review = async () => {
    setLoadingPayload(true);
    setPayloadError(null);
    const response = await api.getOperatorActionPayload(action.id);
    if (response.success) setPayload(JSON.stringify(response.data.arguments, null, 2));
    else setPayloadError(response.error ?? 'Could not load the complete request.');
    setLoadingPayload(false);
  };
  return (
    <article className={styles.actionRow} data-status={action.status}>
      <div className={styles.actionIdentity}>
        <div className={styles.statusIcon} aria-hidden>
          {pending ? <Clock3 size={15} /> : action.status === 'executed' ? <Check size={15} /> : <ShieldX size={15} />}
        </div>
        <div className={styles.actionMain}>
          <div className={styles.actionTitleLine}>
            <strong>{action.tool}</strong>
            <span className={styles.status} data-status={action.status}>{action.status.replace('_', ' ')}</span>
          </div>
          <p>{action.agent?.name ?? 'Hatcher account'} · {action.principalLabel}</p>
          <span className={styles.time}>{formatDate(action.createdAt)}</span>
        </div>
      </div>
      <details className={styles.payload}>
        <summary>Payload preview</summary>
        <pre>{payload ?? JSON.stringify(action.argumentsPreview, null, 2)}</pre>
        <small>Review the complete request before approving. It cannot be changed after approval.</small>
      </details>
      {!payload && <button type="button" className={styles.secondaryButton} disabled={loadingPayload} onClick={() => void review()}>
        {loadingPayload ? 'Loading request…' : 'Review complete request'}
      </button>}
      {payload && <pre className={styles.payload} style={{ maxHeight: 360, overflow: 'auto', whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>{payload}</pre>}
      {payloadError && <p className={styles.failure}>{payloadError}</p>}
      {action.failureMessage && <p className={styles.failure}>{action.failureMessage}</p>}
      {action.authorization?.startsWith('m:') && <small>Automatically approved under your client permissions</small>}
      {pending && permission && !payload && <small>Review the complete request to enable automatic approval for future {permission.label}.</small>}
      {pending && permission && payload && (
        <div className={styles.mediaConsent}>
          <label><input type="checkbox" checked={remember} onChange={e => setRemember(e.target.checked)} /> Allow future {permission.label} from {action.principalLabel}</label>
          {remember && <>
            <p>{permission.description} This permission stays active until you revoke it in Approvals.</p>
            <small>Client ID {action.principalId}</small>
            {permission.models && <>
              {model && <label><input type="checkbox" checked={onlyThisModel} onChange={e => setOnlyThisModel(e.target.checked)} /> Only {model}</label>}
              <div className={styles.mediaLimits}>
                <label>Credits per generation<input inputMode="numeric" placeholder="Unlimited" value={max} onChange={e => setMax(e.target.value)} /></label>
                <label>Credits per UTC day<input inputMode="numeric" placeholder="Unlimited" value={daily} onChange={e => setDaily(e.target.value)} /></label>
              </div>
              <small>Limits start with the next request. Each automated run counts its full quoted maximum, even if it fails. With limits enabled, requests without a maximum or above your limits need manual approval.</small>
              {!valid && <p role="alert">Enter a positive whole number up to 1,000,000,000 or leave the field blank.</p>}
            </>}
          </>}
        </div>
      )}
      {pending && (
        <div className={styles.actions}>
          <button type="button" onClick={() => remember && scope ? onAlways({ scope, maxCredits: max ? Number(max) : null, dailyCredits: daily ? Number(daily) : null, onlyThisModel }) : onApprove(action)} disabled={busy !== null || payload === null || (remember && !valid)} className={styles.primaryButton}>
            {busy === `operator:${action.id}:approve` ? <Loader2 size={14} className={styles.spin} /> : <Check size={14} />} {remember && permission ? `Approve and allow future ${permission.label}` : 'Approve once'}
          </button>
          <button type="button" onClick={() => onReject(action)} disabled={busy !== null} className={styles.rejectButton}>
            {busy === `operator:${action.id}:reject` ? <Loader2 size={14} className={styles.spin} /> : <ShieldX size={14} />} Reject
          </button>
        </div>
      )}
    </article>
  );
}

function CommerceActionRow({ action, busy, onApprove, onReject }: {
  action: CommerceActionRequest;
  busy: string | null;
  onApprove: (action: CommerceActionRequest) => void;
  onReject: (action: CommerceActionRequest) => void;
}) {
  const pending = action.status === 'pending';
  const needsReconciliation = commerceActionNeedsReconciliation(action);
  return (
    <article className={styles.actionRow} data-status={action.status}>
      <div className={styles.actionIdentity}>
        <div className={styles.statusIcon} aria-hidden>
          {pending ? <Clock3 size={15} /> : action.status === 'executed' ? <Check size={15} /> : <ShoppingBag size={15} />}
        </div>
        <div className={styles.actionMain}>
          <div className={styles.actionTitleLine}>
            <strong>{commerceActionLabel(action.action)}</strong>
            <span className={styles.status} data-status={action.status}>{action.status.replaceAll('_', ' ')}</span>
          </div>
          <p>{action.agent.name}{action.externalOrderId ? ` · Order ${action.externalOrderId}` : ''}</p>
          <span className={styles.time}>{formatDate(action.createdAt)}</span>
        </div>
      </div>
      <details className={styles.payload}>
        <summary>Purchase preview</summary>
        <pre>{JSON.stringify(action.argumentsPreview, null, 2)}</pre>
        <small>Private customer fields are redacted. Approval applies once and only to this exact payload.</small>
      </details>
      {(action.failureMessage || needsReconciliation) && (
        <p className={styles.failure}>
          {action.failureMessage ?? 'Payment state is ambiguous. The agent must reconcile the existing attempt; do not approve a replacement payment.'}
        </p>
      )}
      {pending && (
        <div className={styles.actions}>
          <button type="button" onClick={() => onApprove(action)} disabled={busy !== null} className={styles.primaryButton}>
            {busy === `commerce:${action.id}:approve` ? <Loader2 size={14} className={styles.spin} /> : <Check size={14} />} Approve once
          </button>
          <button type="button" onClick={() => onReject(action)} disabled={busy !== null} className={styles.rejectButton}>
            {busy === `commerce:${action.id}:reject` ? <Loader2 size={14} className={styles.spin} /> : <ShieldX size={14} />} Reject
          </button>
        </div>
      )}
    </article>
  );
}

function PolicyEditor({ policy, saving, onChange, onSave }: {
  policy: AutomationPolicy;
  saving: boolean;
  onChange: (policy: AutomationPolicy) => void;
  onSave: () => void;
}) {
  return (
    <section className={styles.policySection} aria-labelledby="execution-policy-title">
      <div className={styles.policyHeading}>
        <div><span>Unified policy</span><h2 id="execution-policy-title">How agents may act</h2><p>One owner policy for routines, outbound MCP tools, and inbound Hatcher Operator clients.</p></div>
        <button type="button" className={styles.primaryButton} onClick={onSave} disabled={saving}>{saving ? <Loader2 size={14} className={styles.spin} /> : <Save size={14} />} Save policy</button>
      </div>
      <div className={styles.policyGrid}>
        <label><span>Scheduled routines</span><select value={policy.executionMode} onChange={(event) => onChange({ ...policy, executionMode: event.target.value as AutomationPolicy['executionMode'] })}><option value="draft_first">Draft first — ask before each run</option><option value="direct">Run automatically within limits</option></select><small>Manual test runs start immediately because your click is the approval.</small></label>
        <label><span>Maximum AI Credits per run</span><input inputMode="numeric" value={policy.maxAiCreditsPerRun ?? ''} onChange={(event) => onChange({ ...policy, maxAiCreditsPerRun: event.target.value ? Number(event.target.value.replace(/\D/g, '')) : null })} placeholder="No workspace cap" /><small>Individual routines may use a lower cap, never a higher one.</small></label>
        <label><span>Default runtime limit</span><select value={policy.defaultMaxRuntimeSeconds} onChange={(event) => onChange({ ...policy, defaultMaxRuntimeSeconds: Number(event.target.value) })}><option value="300">5 minutes</option><option value="900">15 minutes</option><option value="1800">30 minutes</option><option value="3600">60 minutes</option></select><small>Stops a run that takes longer than expected.</small></label>
        <label><span>Outbound MCP tools</span><select value={policy.outboundMcpMode} onChange={(event) => onChange({ ...policy, outboundMcpMode: event.target.value as AutomationPolicy['outboundMcpMode'] })}><option value="ask">Ask me for effectful calls</option><option value="trusted">Follow each connector's tool policy</option><option value="block">Block all effectful calls</option></select><small>“Trusted” still respects tool-scoped grants and connector settings.</small></label>
        <label><span>Hatcher Operator clients</span><select value={policy.operatorMode} onChange={(event) => onChange({ ...policy, operatorMode: event.target.value as AutomationPolicy['operatorMode'] })}><option value="ask">Ask unless pre-approved</option><option value="block">Read-only — block actions</option></select><small>Choose automatic approvals separately for each client and type of request. Blocking actions revokes these permissions.</small></label>
      </div>
      <div className={styles.policyFootnote}><ShieldCheck size={15} /><span>You can revoke each permission independently below.</span></div>
    </section>
  );
}

function CommerceSettingsEditor({ settings, countries, saving, onChange, onCountriesChange, onSave }: {
  settings: CommerceAgentSettings;
  countries: string;
  saving: boolean;
  onChange: (settings: CommerceAgentSettings) => void;
  onCountriesChange: (value: string) => void;
  onSave: () => void;
}) {
  const platformReady = settings.integration.enabled && settings.integration.configured;
  const paymentsReady = platformReady && settings.integration.purchasesEnabled;
  return (
    <section className={styles.policySection} aria-labelledby="commerce-policy-title">
      <div className={styles.policyHeading}>
        <div>
          <span>Agent commerce policy</span>
          <h2 id="commerce-policy-title">Physical purchases</h2>
          <p>Allow this agent to prepare Amazon or eBay orders within an exact owner-controlled limit.</p>
        </div>
        <button type="button" className={styles.primaryButton} onClick={onSave} disabled={saving}>
          {saving ? <Loader2 size={14} className={styles.spin} /> : <Save size={14} />} Save commerce policy
        </button>
      </div>
      <div className={styles.policyGrid}>
        <label>
          <span>Agent access</span>
          <select value={settings.enabled ? 'enabled' : 'disabled'} onChange={(event) => onChange({ ...settings, enabled: event.target.value === 'enabled' })}>
            <option value="disabled">Disabled</option>
            <option value="enabled">Enabled with one-time approvals</option>
          </select>
          <small>Creating an order and paying it each require a separate exact-payload approval.</small>
        </label>
        <label>
          <span>Maximum per order (USDC)</span>
          <input inputMode="decimal" value={settings.maxOrderUsdc} onChange={(event) => onChange({ ...settings, maxOrderUsdc: event.target.value })} />
          <small>Platform ceiling: {settings.platformMaxOrderUsdc} USDC.</small>
        </label>
        <label>
          <span>Allowed destination countries</span>
          <input value={countries} onChange={(event) => onCountriesChange(event.target.value)} placeholder="Romania, Germany" />
          <small>Comma-separated names. Leave blank to allow any supported destination.</small>
        </label>
      </div>
      <div className={styles.policyFootnote}>
        <ShieldCheck size={15} />
        <span>{paymentsReady ? 'Partner connection and real payments are available.' : platformReady ? 'Partner connection is ready; real payments remain globally paused.' : 'Partner connection is not active yet. This policy can be prepared now and remains fail-closed.'}</span>
      </div>
    </section>
  );
}

export default function ApprovalPanel({scope='',inline=false,advanced=false,refreshSignal}:{refreshSignal?:object;scope?:string;inline?:boolean;advanced?:boolean}) {
  const [agentId,setAgentId]=useState(scope);
  const { isAuthenticated, isLoading: authLoading } = useAuth();
  const [agents, setAgents] = useState<Agent[]>([]);
  const [inbox, setInbox] = useState<McpActionInboxResponse>(EMPTY_INBOX);
  const [operatorInbox, setOperatorInbox] = useState<OperatorActionInboxResponse>(EMPTY_OPERATOR_INBOX);
  const [commerceInbox, setCommerceInbox] = useState<CommerceActionInboxResponse>(EMPTY_COMMERCE_INBOX);
  const [status, setStatus] = useState<'all' | McpActionStatus>(advanced?'all':'pending');
  const [loading, setLoading] = useState(true);
  const [emails,setEmails]=useState<Extract<Awaited<ReturnType<typeof api.mailReviews>>,{success:true}>['data']['items']>([]);
  const [busy, setBusy] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [policy, setPolicy] = useState<AutomationPolicy>(DEFAULT_POLICY);
  const [savingPolicy, setSavingPolicy] = useState(false);
  const [commerceSettings, setCommerceSettings] = useState<CommerceAgentSettings | null>(null);
  const [commerceCountries, setCommerceCountries] = useState('');
  const [savingCommerce, setSavingCommerce] = useState(false);

  const load = useCallback(async (quiet = false) => {
    if (!isAuthenticated) {
      setLoading(false);
      return;
    }
    if (!quiet) {
      setLoading(true);
      setMessage(null);
    }
    const [agentsResult, inboxResult, operatorResult, commerceResult,mailResult] = await Promise.all([
      advanced ? api.getMyAgents() : {success:true as const,data:[]},
      api.getMcpActionInbox({
        ...(agentId ? { agentId } : {}),
        ...(status !== 'all' ? { status } : {}),
        limit: 75,
      }),
      api.getOperatorActionInbox({
        ...(agentId ? { agentId } : {}),
        ...(status !== 'all' ? { status } : {}),
        limit: 75,
      }),
      api.getCommerceActionInbox({
        ...(agentId ? { agentId } : {}),
        ...(status !== 'all' ? { status } : {}),
        limit: 75,
      }),
      api.mailReviews(agentId),
    ]);
    if(mailResult.success)setEmails(mailResult.data.items);
    else setMessage(mailResult.error||'Unable to load email reviews.');
    if (agentsResult.success) setAgents(agentsResult.data);
    if (inboxResult.success) {
      setInbox(inboxResult.data);
    } else {
      setMessage(inboxResult.error ?? 'Could not load action approvals.');
    }
    if (operatorResult.success) setOperatorInbox(operatorResult.data);
    else setMessage(operatorResult.error ?? 'Could not load Hatcher Operator approvals.');
    if (commerceResult.success) setCommerceInbox(commerceResult.data);
    else setMessage(commerceResult.error ?? 'Could not load commerce approvals.');
    setLoading(false);
  }, [advanced, agentId, isAuthenticated, status]);

  useEffect(() => {
    if (inline) return;
    return visiblePoll(() => load(true), 30000, true);
  }, [inline, load]);

  // Inline cards follow the shared, visibility-aware inbox summary.
  useEffect(() => {
    if (inline) void load(true);
  }, [inline, load, refreshSignal]);

  useEffect(() => {
    if (!advanced || !isAuthenticated) return;
    void api.getAutomationPolicy().then((result) => {
      if (result.success) setPolicy(result.data.policy);
      else setMessage(result.error ?? 'Could not load automation policy.');
    });
  }, [advanced,isAuthenticated]);

  useEffect(() => {
    setCommerceSettings(null);
    setCommerceCountries('');
    if (!advanced || !isAuthenticated || !agentId) {
      return;
    }
    let cancelled = false;
    void api.getCommerceAgentSettings(agentId).then((result) => {
      if (cancelled) return;
      if (!result.success) {
        setMessage(result.error ?? 'Could not load commerce policy.');
        return;
      }
      setCommerceSettings(result.data.settings);
      setCommerceCountries(result.data.settings.allowedCountries?.join(', ') ?? '');
    });
    return () => { cancelled = true; };
  }, [advanced,agentId, isAuthenticated]);

  const approvals = useHermesApprovals(isAuthenticated && !inline, agentId);


  const run = async (key: string, operation: () => Promise<{ success: boolean; error?: string }>, success: string) => {
    setBusy(key);
    setMessage(null);
    const result = await operation();
    setBusy(null);
    if (!result.success) {
      setMessage(result.error ?? 'Action failed.');
      return;
    }
    invalidateApprovalBadge();
    await load(true);
    setMessage(success);
  };

  const savePolicy = async () => {
    setSavingPolicy(true);
    setMessage(null);
    const result = await api.updateAutomationPolicy({
      executionMode: policy.executionMode,
      maxAiCreditsPerRun: policy.maxAiCreditsPerRun,
      defaultMaxRuntimeSeconds: policy.defaultMaxRuntimeSeconds,
      outboundMcpMode: policy.outboundMcpMode,
      operatorMode: policy.operatorMode,
    });
    setSavingPolicy(false);
    if (!result.success) { setMessage(result.error ?? 'Could not save policy.'); return; }
    setPolicy(result.data.policy);
    setMessage('Execution policy saved. New runs and actions use it immediately.');
  };

  const saveCommercePolicy = async () => {
    if (!agentId || !commerceSettings) return;
    const allowedCountries = commerceCountries
      .split(',')
      .map((country) => country.trim())
      .filter(Boolean);
    setSavingCommerce(true);
    setMessage(null);
    const result = await api.updateCommerceAgentSettings(agentId, {
      enabled: commerceSettings.enabled,
      maxOrderUsdc: commerceSettings.maxOrderUsdc,
      allowedCountries: allowedCountries.length > 0 ? allowedCountries : null,
    });
    setSavingCommerce(false);
    if (!result.success) { setMessage(result.error ?? 'Could not save commerce policy.'); return; }
    setCommerceSettings(result.data.settings);
    setCommerceCountries(result.data.settings.allowedCountries?.join(', ') ?? '');
    setMessage('Commerce policy saved. Purchase actions still require one-time approval.');
  };

  if (authLoading || loading) {
    return <div className={styles.center}><Loader2 size={20} className={styles.spin} /> Loading approvals</div>;
  }
  if (!isAuthenticated) {
    return (
      <div className={styles.center}>
        <ShieldCheck size={24} />
        <strong>Sign in to review agent actions</strong>
        <Link href="/login" className={styles.primaryButton}>Sign in</Link>
      </div>
    );
  }

  return (

<div className={styles.compact}>
{emails.map(mail=><article className={styles.mailReview} key={mail.id}>
 <strong>{mail.agentName} · Review outgoing email</strong>
 <p>{mail.reason.replaceAll('_',' ')} · Expires {formatDate(new Date(mail.expires).toISOString())}</p>
 {mail.delivery==="uncertain" && <p role="alert">Delivery unconfirmed · <Link href={`/dashboard/agent/${mail.agentId}?tab=mail`}>Check Sent</Link></p>}
 <p>To <bdi>{mail.to.join(', ')}</bdi></p>
 <p>Subject <bdi>{mail.subject}</bdi></p>
 <details>
  <summary>Review message and files ({mail.files.length})</summary>
  {mail.text&&<pre>{mail.text}</pre>}
  {mail.html&&<><strong>HTML source</strong><pre>{mail.html}</pre></>}
  {mail.files.map((file,i)=><div key={i}><bdi>{file.filename}</bdi> · {file.bytes} bytes<small> SHA-256 {file.sha256}</small></div>)}
  {mail.delivery==="uncertain"?<p role="alert">Delivery unconfirmed. Compare the recipient, subject and time with Sent before closing. Closing never resends.</p>:mail.delivery==="sending"?<p>Sending…</p>:<>
  <p>Approval sends this exact email once. Only approve files you recognize.</p>
  <button type="button" className={styles.primaryButton} disabled={!!busy||mail.expires<=Date.now()} onClick={()=>void run(mail.id,()=>api.decideMail(mail.id,true),'Mail request processed. Check Sent for delivery status.')}>Approve and send once</button></>}
 </details>
 <button type="button" className={styles.secondaryButton} disabled={!!busy||mail.delivery==="sending"} onClick={()=>void run(mail.id,()=>api.decideMail(mail.id,false),'Review closed.')}>{mail.delivery==="uncertain"?"Close after checking Sent":"Reject email"}</button>
</article>)}
{!inline && <HermesApprovals {...approvals}/>}
{!inline && !advanced && !approvals.prompts.length && !inbox.actions.length && !operatorInbox.actions.length && !commerceInbox.actions.length && !emails.length && !message && <p>No pending actions</p>}
{advanced && <>
          <button type="button" className={styles.refreshButton} onClick={() => { approvals.refresh(); void load(); }} disabled={busy !== null}>
            <RefreshCw size={14} /> Refresh
          </button>
        <PolicyEditor policy={policy} saving={savingPolicy} onChange={setPolicy} onSave={() => void savePolicy()} />

        {agentId && commerceSettings && (
          <CommerceSettingsEditor
            settings={commerceSettings}
            countries={commerceCountries}
            saving={savingCommerce}
            onChange={setCommerceSettings}
            onCountriesChange={setCommerceCountries}
            onSave={() => void saveCommercePolicy()}
          />
        )}

        <div className={styles.controls}>
          <label>
            <span>Agent</span>
            <select value={agentId} onChange={(event) => {
setAgentId(event.target.value);
            }}>
              <option value="">All agents</option>
              {agents.map((agent) => <option value={agent.id} key={agent.id}>{agent.name}</option>)}
            </select>
          </label>
          <div className={styles.filters} role="group" aria-label="Activity status">
            {FILTERS.map((filter) => (
              <button
                type="button"
                key={filter.value}
                aria-pressed={status === filter.value}
                onClick={() => setStatus(filter.value)}
              >
                {filter.label}
              </button>
            ))}
          </div>
        </div>
        {inbox.grants.length > 0 && (
          <section className={styles.section}>
            <div className={styles.sectionHeading}>
              <div><h2>Active tool grants</h2><p>Reusable permission is restricted to one agent, connector, and tool.</p></div>
            </div>
            <div className={styles.grants}>
              {inbox.grants.map((grant) => (
                <GrantRow
                  key={grant.id}
                  grant={grant}
                  busy={busy}
                  onRevoke={(item) => void run(
                    `grant:${item.id}`,
                    () => api.revokeMcpActionGrant(item.id),
                    `${item.tool} grant revoked.`,
                  )}
                />
              ))}
            </div>
          </section>
        )}
</>}
        {message && <div className={styles.message}>{message}</div>}
{(advanced || commerceInbox.actions.length>0) && (        <section className={styles.section}>
          <div className={styles.sectionHeading}>
            <div><h2>Commerce purchase requests</h2><p>Physical orders and payments always require a one-time approval. Reusable grants are never available.</p></div>
            <span>{commerceInbox.actions.length} records</span>
          </div>
          {commerceInbox.actions.length === 0 ? (
            <div className={styles.empty}><ShoppingBag size={22} /><strong>No matching purchase activity</strong><p>Purchase requests from your agents will appear here before an order or payment is executed.</p></div>
          ) : (
            <div className={styles.actionList}>
              {commerceInbox.actions.map((action) => (
                <CommerceActionRow
                  key={action.id}
                  action={action}
                  busy={busy}
                  onApprove={(item) => void run(
                    `commerce:${item.id}:approve`,
                    () => api.approveCommerceAction(item.id),
                    `${commerceActionLabel(item.action)} approved once.`,
                  )}
                  onReject={(item) => void run(
                    `commerce:${item.id}:reject`,
                    () => api.rejectCommerceAction(item.id),
                    `${commerceActionLabel(item.action)} rejected.`,
                  )}
                />
              ))}
            </div>
          )}
        </section>
)}
{(advanced || operatorInbox.actions.length>0) && (        <section className={styles.section}>
          <div className={styles.sectionHeading}>
            <div><h2>Hatcher Operator requests</h2><p>Review the complete request from your MCP client to allow future empty conversations, images and videos, music, speech, dialogue, reference uploads or Canvas download links.</p></div>
            <span>{operatorInbox.actions.length} records</span>
          </div>
          {operatorInbox.mediaGrants?.map(grant => {
            const permission = mediaPermissions[grant.scope ?? 'visual'];
            return (
              <article key={grant.id} className={styles.mediaConsent}>
                <strong>Automatic {permission?.label ?? "media"} · {grant.principalLabel}</strong>
                <small>Client ID {grant.principalId}</small>
                {permission?.models ? <p>{grant.model ?? permission.models} · {grant.maxCredits ?? 'Unlimited'} credits per generation · {grant.dailyCredits ?? 'Unlimited'} credits per UTC day</p> : <p>{permission?.description}</p>}
                <button type="button" className={styles.rejectButton} disabled={busy !== null}
                  onClick={() => void run('revoke:' + grant.id, () => api.revokeOperatorMedia(grant.id), 'Automatic approval revoked.')}>Revoke automatic approval</button>
              </article>
            );
          })}
          {operatorInbox.actions.length === 0 ? (
            <div className={styles.empty}><ShieldCheck size={22} /><strong>No matching Operator activity</strong><p>Payload-bound requests from connected AI clients will appear here.</p></div>
          ) : (
            <div className={styles.actionList}>
              {operatorInbox.actions.map((action) => (
                <OperatorActionRow
                  key={action.id}
                  action={action}
                  busy={busy}
                  onAlways={rules => void run(
                    `operator:${action.id}:approve`,
                    () => api.approveOperatorMedia(action.id, rules),
                    'Request approved. Future permissions saved.',
                  )}
                  onApprove={(item) => void run(
                    `operator:${item.id}:approve`,
                    () => api.approveOperatorAction(item.id),
                    `${item.tool} approved once.`,
                  )}
                  onReject={(item) => void run(
                    `operator:${item.id}:reject`,
                    () => api.rejectOperatorAction(item.id),
                    `${item.tool} rejected.`,
                  )}
                />
              ))}
            </div>
          )}
        </section>
)}
{(advanced || inbox.actions.length>0) && (        <section className={styles.section}>
          <div className={styles.sectionHeading}>
            <div><h2>Connector requests</h2><p>Calls made by Hatcher agents to configured remote MCP connectors.</p></div>
            <span>{inbox.actions.length} records</span>
          </div>
          {inbox.actions.length === 0 ? (
            <div className={styles.empty}><ShieldCheck size={22} /><strong>No matching action activity</strong><p>New effectful MCP calls will appear here before they run.</p></div>
          ) : (
            <div className={styles.actionList}>
              {inbox.actions.map((action) => (
                <ActionRow
                  key={action.id}
                  action={action}
                  busy={busy}
                  onApprove={(item, scope) => void run(
                    `${item.id}:${scope}`,
                    () => api.approveMcpAction(item.id, {
                      scope,
                      ...(scope === 'tool' ? { expiresInMinutes: 1_440 } : {}),
                    }),
                    scope === 'tool' ? `${item.tool} trusted for 24 hours.` : `${item.tool} approved once.`,
                  )}
                  onReject={(item) => void run(
                    `${item.id}:reject`,
                    () => api.rejectMcpAction(item.id),
                    `${item.tool} rejected.`,
                  )}
                />
              ))}
            </div>
          )}
        </section>
)}
</div>);
}
