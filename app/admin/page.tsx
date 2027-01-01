'use client';

import type { AdminAccountState } from '@/lib/admin-account-state';
import { CreditPricing } from '@/components/admin/CreditPricing';
import { AdminPaymentReference } from '@/components/admin/PaymentReference';
import { AccountBillingState } from '@/components/admin/AccountBillingState';

import { useEffect, useState, useMemo, useCallback } from 'react';
import Link from 'next/link';
import { useAuth } from '@/lib/auth-context';
import { api } from '@/lib/api';
import type { Agent, AdminPayment, AdminHealthResponse, FunnelResponse, ChurnRadarResponse, ReferralLeaderboardResponse, SignupHeatmapResponse, ErrorRateResponse, WsCountResponse, LlmStatsResponse, AdminEgressEventsResponse } from '@/lib/api';
import { shortenAddress, timeAgo } from '@/lib/utils';
import { formatFeatureKey } from '@/lib/feature-labels';
import { motion } from 'framer-motion';
import {
  Shield,
  Users,
  Bot,
  Activity,
  DollarSign,
  Search,
  Pause,
  XCircle,
  Zap,
  Layers,
  AlertTriangle,
  RefreshCw,
  MessageSquare,
  UserPlus,
  Wallet,
  Ticket,
  Clock,
  CheckCircle2,
  ExternalLink,
  HeartPulse,
  Database,
  HardDrive,
  Server,
  Download,
  BarChart3,
  TrendingUp,
  PieChart,
  Sunrise,
  Eye,
  Globe,
  Radio,
  Flame,
  PiggyBank,
  ChevronDown,
  ChevronRight,
  ScrollText,
  CreditCard,
  Network,
  type LucideIcon,
} from 'lucide-react';
import { PieChart as RePieChart, Pie, Cell, ResponsiveContainer, Tooltip as ReTooltip, BarChart, Bar, XAxis, YAxis } from 'recharts';
import VeniceBilling from '@/components/admin/VeniceBilling';
import VeniceRetirements from '@/components/admin/VeniceRetirements';
import type { AdminOverviewExtras } from '@/lib/api/types';
import { paymentAmount } from '@/lib/payment-display';
import MailAudit from '@/components/admin/MailAudit';
import RuntimeReliabilityPanel from '@/components/admin/RuntimeReliabilityPanel';


// ── Status filters ───────────────────────────────────────────
const STATUS_FILTERS = [
  { key: 'all', label: 'All' },
  { key: 'active', label: 'Active' },
  { key: 'sleeping', label: 'Sleeping' },
  { key: 'stopped', label: 'Stopped' },
  { key: 'paused', label: 'Paused' },
  { key: 'error', label: 'Error' },
  { key: 'killed', label: 'Killed' },
  { key: 'restarting', label: 'Restarting' },
] as const;

type StatusFilter = (typeof STATUS_FILTERS)[number]['key'];

const pageVariants = {
  hidden: { opacity: 0 },
  visible: { opacity: 1, transition: { duration: 0.4, staggerChildren: 0.08 } },
};

const cardVariants = {
  hidden: { opacity: 0, y: 16 },
  visible: { opacity: 1, y: 0, transition: { duration: 0.4, ease: [0.25, 0.46, 0.45, 0.94] as const } },
};

// ── Stat Card ────────────────────────────────────────────────
function StatCard({
  label,
  value,
  icon: Icon,
  iconColor,
}: {
  label: string;
  value: string | number;
  icon: LucideIcon;
  iconColor: string;
}) {
  return (
    <motion.div className="card glass-noise p-3 sm:p-5" variants={cardVariants}>
      <div className="flex items-start justify-between">
        <div className="flex-1 min-w-0">
          <span className="text-[10px] sm:text-[11px] uppercase tracking-[0.08em] font-semibold block mb-1 sm:mb-2 text-[var(--text-muted)] truncate">
            {label}
          </span>
          <span className="text-lg sm:text-[28px] leading-[1.1] font-bold block text-[var(--text-primary)] truncate">
            {value}
          </span>
        </div>
        <div
          className="w-8 h-8 sm:w-10 sm:h-10 rounded-xl flex items-center justify-center flex-shrink-0"
          style={{ background: iconColor + '18' }}
        >
          <Icon className="w-4 h-4 sm:w-5 sm:h-5" style={{ color: iconColor }} />
        </div>
      </div>
    </motion.div>
  );
}

// ── Status badge ─────────────────────────────────────────────
function StatusBadge({ status }: { status: string }) {
  const classes: Record<string, string> = {
    active: 'badge-active',
    sleeping: 'badge-sleeping',
    paused: 'badge-paused',
    error: 'badge-error',
    killed: 'badge-error',
    restarting: 'inline-flex items-center px-3 py-1 rounded-full text-xs font-medium bg-amber-500/10 text-amber-400 border border-amber-500/20',
  };
  return (
    <span className={classes[status] ?? 'badge-paused'}>
      {(status === 'active' || status === 'restarting') && (
        <span className={`w-1.5 h-1.5 rounded-full mr-1.5 animate-pulse inline-block ${status === 'restarting' ? 'bg-amber-400' : 'bg-green-400'}`} />
      )}
      {status.charAt(0).toUpperCase() + status.slice(1)}
    </span>
  );
}

// ── Framework tag ────────────────────────────────────────────
const FRAMEWORK_META: Record<string, { label: string; color: string; style: string }> = {
  openclaw: { label: 'OpenClaw', color: '#f59e0b', style: 'bg-amber-500/10 text-amber-400 border-amber-500/25' },
  hermes: { label: 'Hermes', color: '#73a4b9', style: 'bg-[#73A4B9]/10 text-[#73A4B9] border-[#73A4B9]/25' },
  ironclaw: { label: 'IronClaw', color: '#00e676', style: 'bg-emerald-500/10 text-emerald-400 border-emerald-500/25' },
};

function FrameworkTag({ framework = 'openclaw' }: { framework?: string }) {
  const meta = FRAMEWORK_META[framework] ?? FRAMEWORK_META.openclaw;
  return <span className={`fw-tag ${meta.style}`}>{meta.label}</span>;
}

// ── Tier badge ──────────────────────────────────────────────
const TIER_STYLES: Record<string, string> = {
  free: 'text-[var(--text-muted)] bg-[rgba(46,43,74,0.3)] border-[var(--border-default)]',
  starter: 'text-blue-400 bg-blue-500/10 border-blue-500/20',
  pro: 'text-amber-400 bg-amber-500/10 border-amber-500/20',
  business: 'text-pink-400 bg-pink-500/10 border-pink-500/20',
  founders_annual: 'text-cyan-400 bg-cyan-500/10 border-cyan-500/20',
  founding_member: 'text-purple-400 bg-purple-500/10 border-purple-500/20',
  banned: 'text-red-400 bg-red-500/10 border-red-500/20',
};
function TierBadge({ tier }: { tier: string }) {
  const style = TIER_STYLES[tier] ?? TIER_STYLES.free;
  const label = tier === 'founding_member' ? 'Founding Lifetime' : formatFeatureKey(tier || 'free');
  return (
    <span className={`text-[10px] font-semibold px-2 py-0.5 rounded-full border uppercase ${style}`}>
      {label}
    </span>
  );
}

// ── Admin agent type ─────────────────────────────────────────
type AdminAgent = Agent & { ownerUsername?: string; ownerWallet: string | null };

type AdminReferralUser = {
  id: string;
  email: string;
  username: string | null;
  referralCode?: string | null;
};

type AdminUserReferralReceived = {
  id: string;
  referrer: AdminReferralUser;
  rewardClaimed: boolean;
  isFlagged: boolean;
  flagReason: string | null;
  signupIp: string | null;
  signupUserAgent?: string | null;
  createdAt: string;
};

type AdminUserReferralGiven = {
  id: string;
  referred: AdminReferralUser & {
    tier: string;
    emailVerified: boolean;
    aiCreditsBalance: number;
    createdAt: string;
  };
  rewardClaimed: boolean;
  isFlagged: boolean;
  flagReason: string | null;
  signupIp: string | null;
  signupUserAgent: string | null;
  createdAt: string;
};

type AdminReferralCreditGrant = {
  id: string;
  creditsGranted: number;
  creditsRemaining: number;
  source: string;
  description: string | null;
  metadata: unknown;
  createdAt: string;
  expiresAt: string | null;
};

type AdminUserRow = AdminAccountState & {
  id: string;
  email: string;
  username: string;
  walletAddress: string | null;
  tier: string;
  isAdmin: boolean;
  agentCount: number;
  paymentCount: number;
  referralGivenCount?: number;
  aiCreditsBalance: number;
  createdAt: string;
  emailVerified: boolean;
  referredBy: {
    referralId: string;
    referrerId: string;
    referrerEmail: string;
    referrerUsername: string | null;
    referrerReferralCode: string | null;
    rewardClaimed: boolean;
    isFlagged: boolean;
    flagReason: string | null;
    signupIp: string | null;
    createdAt: string;
  } | null;
};

// ═════════════════════════════════════════════════════════════
// Admin Page
// ═════════════════════════════════════════════════════════════
// ── Analytics Tab ─────────────────────────────────────────────

// Shared types for Phase C cards. Kept inline so we don't leak admin-only
// response shapes into the shared package.
type RetentionCohortRow = {
  cohortWeek: string;
  cohortSize: number;
  day1: number | null;
  day7: number | null;
  day14: number | null;
  day30: number | null;
};
type IntegrationHealthRow = {
  platform: string;
  successCount: number;
  failureCount: number;
  totalDeliveries: number;
  successRate: number;
};
type StripeDisputeRow = {
  id: string;
  amount: number;
  currency: string;
  reason: string;
  status: string;
  evidenceDueBy: string | null;
  chargeId: string | null;
  createdAt: string;
};
type LiveStatsShape = {
  onlineUsers: number;
  pageViewsToday: number;
  uniqueVisitors: number;
  timestamp: string;
};

// Small helper: Tailwind-ish pct pill colour based on D30 ordering.
function cohortPctClass(pct: number): string {
  if (pct >= 40) return 'text-emerald-400 bg-emerald-500/10';
  if (pct >= 20) return 'text-amber-400 bg-amber-500/10';
  if (pct > 0) return 'text-orange-400 bg-orange-500/10';
  return 'text-[var(--text-muted)] bg-[rgba(46,43,74,0.3)]';
}

// Card skeleton — kept deliberately short. Matches the p-4 rounded-xl
// layout used by every other card in this tab so loading states don't
// shift the grid.
function AnalyticsCardSkeleton({ label }: { label: string }) {
  return (
    <div className="p-4 rounded-xl border border-[var(--border-primary)] bg-[var(--bg-secondary)]">
      <div className="text-[10px] uppercase tracking-wider font-semibold text-[var(--text-muted)] mb-3">{label}</div>
      <div className="space-y-2">
        <div className="h-4 rounded shimmer" />
        <div className="h-4 rounded w-3/4 shimmer" />
        <div className="h-4 rounded w-1/2 shimmer" />
      </div>
    </div>
  );
}

function AnalyticsTab() {
  const [funnel, setFunnel] = useState<FunnelResponse | null>(null);
  const [churn, setChurn] = useState<ChurnRadarResponse | null>(null);
  const [referrals, setReferrals] = useState<ReferralLeaderboardResponse | null>(null);
  const [heatmap, setHeatmap] = useState<SignupHeatmapResponse | null>(null);
  const [errorRate, setErrorRate] = useState<ErrorRateResponse | null>(null);
  const [wsCount, setWsCount] = useState<WsCountResponse | null>(null);
  const [llmStats, setLlmStats] = useState<LlmStatsResponse | null>(null);

  // Phase C additions. All independent of Phase B — any one failing
  // doesn't block the others.
  const [cohorts, setCohorts] = useState<RetentionCohortRow[] | null>(null);
  const [integrationHealth, setIntegrationHealth] = useState<IntegrationHealthRow[] | null>(null);
  const [disputes, setDisputes] = useState<{ rows: StripeDisputeRow[]; error?: string } | null>(null);
  const [landingStats, setLandingStats] = useState<LiveStatsShape | null>(null);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      const [f, c, r, h, e, w, l, coh, ih, dis, live] = await Promise.all([
        api.adminGetFunnel().catch(() => null),
        api.adminGetChurnRadar().catch(() => null),
        api.adminGetReferrals().catch(() => null),
        api.adminGetSignupHeatmap().catch(() => null),
        api.adminGetErrorRate().catch(() => null),
        api.adminGetWsCount().catch(() => null),
        api.adminGetLlmStats().catch(() => null),
        api.adminGetRetentionCohort().catch(() => null),
        api.adminGetIntegrationHealth().catch(() => null),
        api.adminGetStripeDisputes().catch(() => null),
        api.adminGetLiveStats().catch(() => null),
      ]);
      if (cancelled) return;
      if (f?.success) setFunnel(f.data);
      if (c?.success) setChurn(c.data);
      if (r?.success) setReferrals(r.data);
      if (h?.success) setHeatmap(h.data);
      if (e?.success) setErrorRate(e.data);
      if (w?.success) setWsCount(w.data);
      if (l?.success) setLlmStats(l.data);
      if (coh?.success) setCohorts(coh.data.cohorts);
      if (ih?.success) setIntegrationHealth(ih.data.health);
      if (dis?.success) setDisputes({ rows: dis.data.disputes, error: dis.data.error });
      if (live?.success) setLandingStats(live.data);
    }
    load();
    const t = setInterval(load, 60_000);
    return () => { cancelled = true; clearInterval(t); };
  }, []);

  // Identify highest-D30 cohort so we can highlight its row. Null D30
  // cells (un-elapsed windows) never win — we only consider numbers.
  const bestD30Idx = useMemo(() => {
    if (!cohorts || cohorts.length === 0) return -1;
    let best = -1;
    let bestRate = -1;
    cohorts.forEach((c, i) => {
      if (c.day30 != null && c.cohortSize > 0) {
        const rate = c.day30 / c.cohortSize;
        if (rate > bestRate) { bestRate = rate; best = i; }
      }
    });
    return best;
  }, [cohorts]);

  return (
    <div className="space-y-6">
      {/* Top KPI row */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
        <div className="p-4 rounded-xl border border-[var(--border-primary)] bg-[var(--bg-secondary)]">
          <div className="flex items-center gap-2 mb-2">
            <Activity size={14} className="text-[#4ADE80]" />
            <span className="text-[10px] uppercase tracking-wider font-semibold text-[var(--text-muted)]">Active WebSockets</span>
          </div>
          <div className="text-2xl font-bold text-[var(--text-primary)]">{wsCount ? wsCount.total : '—'}</div>
          <div className="text-[11px] text-[var(--text-muted)] mt-1">
            {wsCount ? `${wsCount.chat} chat / ${wsCount.logs} logs / ${wsCount.terminal} term` : ''}
          </div>
        </div>
        <div className="p-4 rounded-xl border border-[var(--border-primary)] bg-[var(--bg-secondary)]">
          <div className="flex items-center gap-2 mb-2">
            <AlertTriangle size={14} className={errorRate && errorRate.deltaPct > 20 ? 'text-[#F87171]' : 'text-[#FBBF24]'} />
            <span className="text-[10px] uppercase tracking-wider font-semibold text-[var(--text-muted)]">Errors (24h)</span>
          </div>
          <div className="text-2xl font-bold text-[var(--text-primary)]">{errorRate ? errorRate.current24h : '—'}</div>
          <div className="text-[11px] text-[var(--text-muted)] mt-1">
            {errorRate ? `${errorRate.deltaPct >= 0 ? '↑' : '↓'} ${Math.abs(errorRate.deltaPct)}% vs prev 24h` : ''}
          </div>
        </div>
        <div className="p-4 rounded-xl border border-[var(--border-primary)] bg-[var(--bg-secondary)]">
          <div className="flex items-center gap-2 mb-2">
            <Zap size={14} className="text-[#F472B6]" />
            <span className="text-[10px] uppercase tracking-wider font-semibold text-[var(--text-muted)]">Rate-limit hits (today)</span>
          </div>
          <div className="text-2xl font-bold text-[var(--text-primary)]">{llmStats ? llmStats.rateLimitHitsToday : '—'}</div>
          <div className="text-[11px] text-[var(--text-muted)] mt-1">
            {llmStats ? `yesterday: ${llmStats.rateLimitHitsYesterday}` : ''}
          </div>
        </div>
      </div>

      {/* Funnel */}
      {funnel && (
        <div className="p-4 rounded-xl border border-[var(--border-primary)] bg-[var(--bg-secondary)]">
          <div className="text-[10px] uppercase tracking-wider font-semibold text-[var(--text-muted)] mb-3">Signup Funnel (last {funnel.windowDays}d)</div>
          <div className="space-y-2">
            {funnel.stages.map((s, i) => (
              <div key={s.key} className="flex items-center gap-3">
                <span className="w-32 text-xs text-[var(--text-muted)]">{s.label}</span>
                <div className="flex-1 h-6 rounded bg-[var(--bg-tertiary)] relative overflow-hidden">
                  <div className="h-full bg-[var(--color-accent)]" style={{ width: `${s.percent}%` }} />
                  <span className="absolute inset-0 flex items-center px-2 text-xs font-mono text-[var(--text-primary)]">
                    {s.count} ({s.percent}%)
                    {i > 0 && funnel.stages[i - 1].count > 0 && (
                      <span className="ml-2 text-[var(--text-muted)]">
                        {Math.round((s.count / funnel.stages[i - 1].count) * 100)}% conv
                      </span>
                    )}
                  </span>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Churn + Referrals side by side */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {churn && (
          <div className="p-4 rounded-xl border border-[var(--border-primary)] bg-[var(--bg-secondary)]">
            <div className="text-[10px] uppercase tracking-wider font-semibold text-[var(--text-muted)] mb-3">Churn Radar (paying, idle ≥{churn.thresholdDays}d)</div>
            {churn.atRisk.length === 0 ? (
              <div className="text-xs text-[var(--text-muted)]">No at-risk paying users</div>
            ) : (
              <div className="space-y-1 max-h-64 overflow-y-auto">
                {churn.atRisk.slice(0, 10).map(u => (
                  <div key={u.userId} className="flex items-center justify-between text-xs border-b border-[var(--border-primary)]/40 py-1">
                    <span className="truncate text-[var(--text-primary)]">{u.email}</span>
                    <span className="text-[var(--text-muted)] font-mono">
                      {formatFeatureKey(u.tier)} · {u.lastAgentActivity
                        ? `${Math.floor((Date.now() - new Date(u.lastAgentActivity).getTime()) / (24 * 3600 * 1000))}d ago`
                        : 'never'}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
        {referrals && (
          <div className="p-4 rounded-xl border border-[var(--border-primary)] bg-[var(--bg-secondary)]">
            <div className="text-[10px] uppercase tracking-wider font-semibold text-[var(--text-muted)] mb-3">Referral Leaderboard (top 10)</div>
            {referrals.leaderboard.length === 0 ? (
              <div className="text-xs text-[var(--text-muted)]">No referrals yet</div>
            ) : (
              <div className="space-y-1">
                {referrals.leaderboard.map((r, i) => (
                  <div key={r.userId} className="flex items-center justify-between text-xs border-b border-[var(--border-primary)]/40 py-1">
                    <span className="truncate text-[var(--text-primary)]">
                      <span className="text-[var(--text-muted)] mr-2">#{i + 1}</span>{r.email}
                    </span>
                    <span className="font-mono text-[var(--color-accent)]">{r.referralCount}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>

      {/* LLM proxy stats */}
      {llmStats && (
        <div className="p-4 rounded-xl border border-[var(--border-primary)] bg-[var(--bg-secondary)]">
          <div className="text-[10px] uppercase tracking-wider font-semibold text-[var(--text-muted)] mb-3">LLM Proxy — hosted requests/day (last 7d)</div>
          <ResponsiveContainer width="100%" height={140}>
            <BarChart data={llmStats.perDay}>
              <XAxis dataKey="date" tick={{ fontSize: 10 }} stroke="var(--text-muted)" />
              <YAxis tick={{ fontSize: 10 }} stroke="var(--text-muted)" />
              <ReTooltip contentStyle={{ background: 'var(--bg-secondary)', border: '1px solid var(--border-primary)' }} />
              <Bar dataKey="messages" fill="var(--color-accent)" />
            </BarChart>
          </ResponsiveContainer>
          <div className="mt-3 pt-3 border-t border-[var(--border-primary)]/40">
            <div className="text-[10px] uppercase tracking-wider text-[var(--text-muted)] mb-2">Top 10 users (last 7d)</div>
            {llmStats.topUsers.length === 0 ? (
              <div className="text-xs text-[var(--text-muted)]">No activity yet</div>
            ) : llmStats.topUsers.map(u => (
              <div key={u.userId} className="flex justify-between text-xs py-0.5">
                <span className="truncate text-[var(--text-primary)]">{u.email}</span>
                <span className="font-mono text-[var(--text-muted)]">{u.messagesLast7d.toLocaleString()} · {formatFeatureKey(u.tier)}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Heatmap */}
      {heatmap && (
        <div className="p-4 rounded-xl border border-[var(--border-primary)] bg-[var(--bg-secondary)]">
          <div className="text-[10px] uppercase tracking-wider font-semibold text-[var(--text-muted)] mb-3">Signup Heatmap (all time, day × hour UTC)</div>
          <div className="grid grid-cols-[auto_repeat(24,1fr)] gap-0.5 text-[9px]">
            <div />
            {Array.from({ length: 24 }, (_, h) => (
              <div key={h} className="text-center text-[var(--text-muted)]">{h}</div>
            ))}
            {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((day, dow) => (
              <>
                <div key={`label-${dow}`} className="text-[var(--text-muted)] pr-1">{day}</div>
                {Array.from({ length: 24 }, (_, h) => {
                  const cell = heatmap.cells.find(c => c.dow === dow && c.hour === h);
                  const count = cell?.count ?? 0;
                  const intensity = heatmap.max > 0 ? count / heatmap.max : 0;
                  return (
                    <div
                      key={`${dow}-${h}`}
                      title={`${day} ${h}:00 UTC — ${count} signups`}
                      className="aspect-square rounded-sm"
                      style={{ backgroundColor: `rgba(139, 92, 246, ${0.08 + intensity * 0.92})` }}
                    />
                  );
                })}
              </>
            ))}
          </div>
        </div>
      )}

      {/* ─── Phase C cards ──────────────────────────────────── */}

      {/* Landing Traffic */}
      {landingStats ? (
        <div className="p-4 rounded-xl border border-[var(--border-primary)] bg-[var(--bg-secondary)]">
          <div className="flex items-center gap-2 mb-3">
            <Globe size={14} className="text-violet-400" />
            <span className="text-[10px] uppercase tracking-wider font-semibold text-[var(--text-muted)]">Landing Traffic (today, UTC)</span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="p-3 rounded-lg bg-[var(--bg-card)] border border-[var(--border-default)]">
              <div className="text-[10px] text-[var(--text-muted)] uppercase tracking-wider mb-1">Online</div>
              <div className="text-2xl font-bold text-emerald-400">{landingStats.onlineUsers.toLocaleString()}</div>
            </div>
            <div className="p-3 rounded-lg bg-[var(--bg-card)] border border-[var(--border-default)]">
              <div className="text-[10px] text-[var(--text-muted)] uppercase tracking-wider mb-1">Pageviews</div>
              <div className="text-2xl font-bold text-[var(--text-primary)]">{landingStats.pageViewsToday.toLocaleString()}</div>
            </div>
            <div className="p-3 rounded-lg bg-[var(--bg-card)] border border-[var(--border-default)]">
              <div className="text-[10px] text-[var(--text-muted)] uppercase tracking-wider mb-1">Unique Visitors</div>
              <div className="text-2xl font-bold text-[var(--text-primary)]">{landingStats.uniqueVisitors.toLocaleString()}</div>
            </div>
          </div>
          <div className="text-[10px] text-[var(--text-muted)] mt-2">
            Beacon: <code className="font-mono">/analytics/pageview</code> · HLL-hashed IPs, zero PII
          </div>
        </div>
      ) : (
        <AnalyticsCardSkeleton label="Landing Traffic (today, UTC)" />
      )}

      {/* Retention Cohort grid */}
      {cohorts ? (
        <div className="p-4 rounded-xl border border-[var(--border-primary)] bg-[var(--bg-secondary)]">
          <div className="flex items-center gap-2 mb-3">
            <TrendingUp size={14} className="text-emerald-400" />
            <span className="text-[10px] uppercase tracking-wider font-semibold text-[var(--text-muted)]">Retention Cohort (last 8 weeks)</span>
          </div>
          {cohorts.length === 0 ? (
            <div className="text-xs text-[var(--text-muted)]">No cohort data yet — insufficient signup volume.</div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="text-[10px] uppercase tracking-wider text-[var(--text-muted)] border-b border-[var(--border-primary)]/40">
                    <th className="text-left font-semibold py-2 pr-3">Cohort Week</th>
                    <th className="text-right font-semibold py-2 px-3">Size</th>
                    <th className="text-right font-semibold py-2 px-3">D1</th>
                    <th className="text-right font-semibold py-2 px-3">D7</th>
                    <th className="text-right font-semibold py-2 px-3">D14</th>
                    <th className="text-right font-semibold py-2 px-3">D30</th>
                  </tr>
                </thead>
                <tbody>
                  {cohorts.map((row, i) => {
                    const isBest = i === bestD30Idx;
                    const renderCell = (val: number | null) => {
                      if (val == null) return <span className="text-[var(--text-muted)]">—</span>;
                      const pct = row.cohortSize > 0 ? Math.round((val / row.cohortSize) * 100) : 0;
                      return (
                        <span className="inline-flex items-center gap-1.5">
                          <span className="font-mono text-[var(--text-primary)]">{val} / {row.cohortSize}</span>
                          <span className={`px-1.5 py-0.5 rounded text-[10px] font-semibold ${cohortPctClass(pct)}`}>{pct}%</span>
                        </span>
                      );
                    };
                    return (
                      <tr
                        key={row.cohortWeek}
                        className={`border-b border-[var(--border-primary)]/20 ${isBest ? 'bg-[var(--color-accent)]/5' : ''}`}
                        style={isBest ? { borderLeft: '2px solid var(--color-accent)' } : undefined}
                      >
                        <td className="py-2 pr-3 font-mono text-[var(--text-primary)]">{row.cohortWeek}</td>
                        <td className="py-2 px-3 text-right font-mono text-[var(--text-muted)]">{row.cohortSize}</td>
                        <td className="py-2 px-3 text-right">{renderCell(row.day1)}</td>
                        <td className="py-2 px-3 text-right">{renderCell(row.day7)}</td>
                        <td className="py-2 px-3 text-right">{renderCell(row.day14)}</td>
                        <td className="py-2 px-3 text-right">{renderCell(row.day30)}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      ) : (
        <AnalyticsCardSkeleton label="Retention Cohort (last 8 weeks)" />
      )}

      {/* Integration Health + Stripe Disputes side by side */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {integrationHealth ? (
          <div className="p-4 rounded-xl border border-[var(--border-primary)] bg-[var(--bg-secondary)]">
            <div className="flex items-center gap-2 mb-3">
              <Network size={14} className="text-cyan-400" />
              <span className="text-[10px] uppercase tracking-wider font-semibold text-[var(--text-muted)]">Integration Health (last 24h)</span>
            </div>
            {integrationHealth.length === 0 ? (
              <div className="text-xs text-[var(--text-muted)]">No integration deliveries in the last 24h.</div>
            ) : (
              <div className="space-y-2">
                {integrationHealth.map((row) => {
                  const pct = Math.round(row.successRate * 100);
                  // Degraded threshold = 95%. Below that, flag red.
                  const degraded = pct < 95;
                  return (
                    <div key={row.platform} className="p-2.5 rounded-lg bg-[var(--bg-card)] border border-[var(--border-default)]">
                      <div className="flex items-center justify-between mb-1.5">
                        <span className="text-xs font-semibold text-[var(--text-primary)] capitalize">{row.platform}</span>
                        <span className={`text-xs font-mono font-semibold ${degraded ? 'text-red-400' : 'text-emerald-400'}`}>
                          {pct}%
                        </span>
                      </div>
                      <div className="h-1.5 rounded-full bg-[var(--bg-tertiary)] overflow-hidden">
                        <div
                          className={`h-full ${degraded ? 'bg-red-500' : 'bg-emerald-500'}`}
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                      <div className="flex justify-between mt-1 text-[10px] text-[var(--text-muted)]">
                        <span>{row.successCount} ok · {row.failureCount} fail</span>
                        <span>{row.totalDeliveries} total</span>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        ) : (
          <AnalyticsCardSkeleton label="Integration Health (last 24h)" />
        )}

        {disputes ? (
          <div className="p-4 rounded-xl border border-[var(--border-primary)] bg-[var(--bg-secondary)]">
            <div className="flex items-center gap-2 mb-3">
              <CreditCard size={14} className="text-red-400" />
              <span className="text-[10px] uppercase tracking-wider font-semibold text-[var(--text-muted)]">Stripe Disputes (recent 10)</span>
            </div>
            {disputes.error && (
              <div className="mb-3 p-2 rounded-md bg-amber-500/10 border border-amber-500/20 text-[11px] text-amber-400 flex items-start gap-2">
                <AlertTriangle size={12} className="mt-0.5 flex-shrink-0" />
                <span>{disputes.error}</span>
              </div>
            )}
            {disputes.rows.length === 0 ? (
              <div className="text-xs text-[var(--text-muted)] flex items-center gap-2">
                <CheckCircle2 size={14} className="text-emerald-400" />
                No recent disputes · Stripe clean
              </div>
            ) : (
              <div className="space-y-1.5 max-h-64 overflow-y-auto">
                {disputes.rows.map((d) => {
                  // Evidence countdown — humans grok "3 days left" faster than
                  // an ISO timestamp. Negative values mean already past due.
                  let evidenceLabel: string | null = null;
                  if (d.evidenceDueBy) {
                    const diffMs = new Date(d.evidenceDueBy).getTime() - Date.now();
                    const days = Math.round(diffMs / 86_400_000);
                    if (diffMs < 0) evidenceLabel = `${Math.abs(days)}d overdue`;
                    else if (days === 0) evidenceLabel = 'due today';
                    else evidenceLabel = `${days}d left`;
                  }
                  const statusColor =
                    d.status === 'won' ? 'bg-emerald-500/10 text-emerald-400'
                    : d.status === 'lost' ? 'bg-red-500/10 text-red-400'
                    : 'bg-amber-500/10 text-amber-400';
                  return (
                    <div key={d.id} className="p-2 rounded-lg bg-[var(--bg-card)] border border-[var(--border-default)] text-xs">
                      <div className="flex items-center justify-between mb-1">
                        <span className="font-mono text-[var(--text-primary)]">
                          {(d.amount / 100).toFixed(2)} {d.currency.toUpperCase()}
                        </span>
                        <span className={`px-1.5 py-0.5 rounded text-[10px] font-semibold ${statusColor}`}>{d.status}</span>
                      </div>
                      <div className="text-[var(--text-muted)] truncate">{d.reason.replace(/_/g, ' ')}</div>
                      <div className="flex justify-between text-[10px] text-[var(--text-muted)] mt-0.5">
                        <span>{new Date(d.createdAt).toLocaleDateString()}</span>
                        {evidenceLabel && (
                          <span className={evidenceLabel.includes('overdue') ? 'text-red-400' : 'text-amber-400'}>
                            evidence: {evidenceLabel}
                          </span>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        ) : (
          <AnalyticsCardSkeleton label="Stripe Disputes (recent 10)" />
        )}
      </div>
    </div>
  );
}

function EgressTab() {
  const [agentId, setAgentId] = useState('');
  const [data, setData] = useState<AdminEgressEventsResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async (filterAgentId: string) => {
    setLoading(true);
    setError(null);
    const cleanAgentId = filterAgentId.trim();
    const res = await api.adminGetEgressEvents({
      limit: 100,
      ...(cleanAgentId ? { agentId: cleanAgentId } : {}),
    });
    setLoading(false);
    if (res.success) setData(res.data);
    else setError(res.error);
  }, []);

  useEffect(() => {
    void load('');
  }, [load]);

  const events = data?.events ?? [];
  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h2 className="text-lg font-semibold text-[var(--text-primary)]">Agent egress</h2>
          <p className="mt-1 text-sm text-[var(--text-muted)]">
            Recent CONNECT decisions from agent containers. Public HTTPS should pass; private/internal targets stay blocked.
          </p>
        </div>
        <form
          onSubmit={(event) => {
            event.preventDefault();
            void load(agentId);
          }}
          className="flex flex-col gap-2 sm:flex-row sm:items-center"
        >
          <input
            value={agentId}
            onChange={(event) => setAgentId(event.target.value)}
            placeholder="Filter agent id"
            className="h-10 min-w-0 rounded-lg border border-[var(--border-default)] bg-[var(--bg-card)] px-3 text-sm text-[var(--text-primary)] outline-none focus:border-[var(--color-accent)] sm:w-72"
          />
          <button type="submit" disabled={loading} className="btn-secondary h-10 justify-center text-sm">
            <RefreshCw size={14} className={loading ? 'animate-spin' : ''} />
            Refresh
          </button>
        </form>
      </div>

      {error && (
        <div className="rounded-lg border border-red-500/20 bg-red-500/10 px-3 py-2 text-sm text-red-300">
          {error}
        </div>
      )}

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <StatCard label="Allowed" value={data?.summary.allowed ?? 0} icon={CheckCircle2} iconColor="#4ADE80" />
        <StatCard label="Blocked" value={data?.summary.blocked ?? 0} icon={AlertTriangle} iconColor="#F87171" />
        <StatCard label="Hosts" value={data?.summary.hosts.length ?? 0} icon={Globe} iconColor="#60A5FA" />
      </div>

      {data?.summary.hosts.length ? (
        <div className="rounded-xl border border-[var(--border-default)] bg-[var(--bg-elevated)] p-4">
          <div className="mb-3 text-[10px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">Top hosts</div>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {data.summary.hosts.slice(0, 9).map((host) => (
              <div key={host.host} className="rounded-lg border border-[var(--border-default)] bg-[var(--bg-card)] p-3">
                <div className="truncate font-mono text-xs text-[var(--text-primary)]">{host.host}</div>
                <div className="mt-2 flex items-center gap-2 text-[11px] text-[var(--text-muted)]">
                  <span className="text-emerald-400">{host.allowed} allowed</span>
                  <span>{host.blocked} blocked</span>
                </div>
              </div>
            ))}
          </div>
        </div>
      ) : null}

      <div className="overflow-x-auto rounded-xl border border-[var(--border-default)] bg-[var(--bg-elevated)]">
        <table className="w-full min-w-[860px] text-left text-sm">
          <thead>
            <tr className="border-b border-[var(--border-default)] text-[11px] uppercase tracking-wider text-[var(--text-muted)]">
              <th className="px-4 py-3">Time</th>
              <th className="px-4 py-3">Agent</th>
              <th className="px-4 py-3">Host</th>
              <th className="px-4 py-3">Decision</th>
              <th className="px-4 py-3">Reason</th>
              <th className="px-4 py-3">Rate</th>
            </tr>
          </thead>
          <tbody>
            {events.map((event) => (
              <tr key={event.id} className="border-b border-[var(--border-default)]/60 last:border-0">
                <td className="px-4 py-3 text-xs text-[var(--text-muted)]">{timeAgo(event.timestamp)}</td>
                <td className="px-4 py-3">
                  <Link href={`/admin/agent/${event.agentId}`} className="font-mono text-xs text-[var(--color-accent)] hover:underline">
                    {event.agentId.slice(0, 12)}
                  </Link>
                </td>
                <td className="px-4 py-3">
                  <div className="font-mono text-xs text-[var(--text-primary)]">{event.host}:{event.port}</div>
                  {event.address && <div className="text-[10px] text-[var(--text-muted)]">{event.address}</div>}
                </td>
                <td className="px-4 py-3">
                  <span className={`rounded-full px-2 py-1 text-[11px] font-semibold ${event.allowed ? 'bg-emerald-500/10 text-emerald-400' : 'bg-red-500/10 text-red-400'}`}>
                    {event.allowed ? 'Allowed' : 'Blocked'}
                  </span>
                </td>
                <td className="px-4 py-3 text-xs text-[var(--text-muted)]">{event.reason ?? 'public_https'}</td>
                <td className="px-4 py-3 text-xs text-[var(--text-muted)]">
                  {event.rateLimit ? `${event.rateLimit.remaining}/${event.rateLimit.limit} left` : 'n/a'}
                </td>
              </tr>
            ))}
            {!events.length && (
              <tr>
                <td colSpan={6} className="px-4 py-8 text-center text-sm text-[var(--text-muted)]">
                  {loading ? 'Loading egress events...' : 'No egress events found.'}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}

// ── Audit Log Tab ─────────────────────────────────────────────
type AuditEntry = {
  ts: string;
  adminId: string;
  adminEmail: string | null;
  action: string;
  details: Record<string, unknown>;
};

const COMMON_AUDIT_FILTERS = ['agent:', 'user:', 'ticket:', 'agent:kill', 'agent:pause'] as const;

function auditGroup(action: string): string {
  if (action.includes(':')) return `${action.split(':')[0]}:`;
  if (action.includes('.')) return `${action.split('.')[0]}.`;
  return action;
}

function auditActionLabel(action: string): string {
  return action.replace(/[:._-]+/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
}

function auditActionTone(action: string): string {
  if (action.includes('kill') || action.includes('ban') || action.includes('reject') || action.includes('freeze')) {
    return 'border-red-500/25 bg-red-500/10 text-red-300';
  }
  if (action.includes('pause') || action.includes('status') || action.includes('toggle')) {
    return 'border-amber-500/25 bg-amber-500/10 text-amber-300';
  }
  if (action.includes('approve') || action.includes('unban') || action.includes('unfreeze') || action.includes('payout')) {
    return 'border-emerald-500/25 bg-emerald-500/10 text-emerald-300';
  }
  return 'border-[var(--color-accent)]/25 bg-[var(--color-accent)]/10 text-[var(--color-accent)]';
}

function formatAuditValue(value: unknown): string {
  if (value == null) return 'null';
  if (typeof value === 'string') return value;
  if (typeof value === 'number' || typeof value === 'boolean') return String(value);
  return JSON.stringify(value);
}

function AuditLogTab() {
  const [entries, setEntries] = useState<AuditEntry[] | null>(null);
  const [meta, setMeta] = useState<{ total: number; limit: number } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [actionFilter, setActionFilter] = useState('');
  const [expandedIdx, setExpandedIdx] = useState<number | null>(null);
  const [loading, setLoading] = useState(false);

  const load = async (action?: string) => {
    setLoading(true);
    setError(null);
    const res = await api.adminGetAuditLog({ limit: 100, action: action?.trim() || undefined });
    setLoading(false);
    if (res.success) {
      setEntries(res.data.entries);
      setMeta({ total: res.data.total, limit: res.data.limit });
    } else {
      setError(res.error);
      setEntries([]);
      setMeta(null);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const summary = useMemo(() => {
    const rows = entries ?? [];
    const uniqueAdmins = new Set(rows.map((e) => e.adminEmail ?? e.adminId)).size;
    const uniqueActions = new Set(rows.map((e) => e.action)).size;
    const newest = rows[0]?.ts ? new Date(rows[0].ts) : null;
    const oldest = rows.at(-1)?.ts ? new Date(rows.at(-1)!.ts) : null;
    const windowLabel = newest && oldest
      ? `${oldest.toLocaleDateString()} - ${newest.toLocaleDateString()}`
      : 'No window';
    return { uniqueAdmins, uniqueActions, windowLabel };
  }, [entries]);

  const quickFilters = useMemo(() => {
    const fromEntries = entries ? entries.map((e) => auditGroup(e.action)) : [];
    return Array.from(new Set([...COMMON_AUDIT_FILTERS, ...fromEntries])).slice(0, 8);
  }, [entries]);

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="rounded-xl border border-[var(--border-primary)] bg-[var(--bg-secondary)] p-3">
          <p className="text-[10px] uppercase tracking-wider font-semibold text-[var(--text-muted)]">Shown</p>
          <p className="mt-1 text-xl font-bold text-[var(--text-primary)]">{entries?.length ?? '—'}</p>
        </div>
        <div className="rounded-xl border border-[var(--border-primary)] bg-[var(--bg-secondary)] p-3">
          <p className="text-[10px] uppercase tracking-wider font-semibold text-[var(--text-muted)]">Actions</p>
          <p className="mt-1 text-xl font-bold text-[var(--text-primary)]">{entries ? summary.uniqueActions : '—'}</p>
        </div>
        <div className="rounded-xl border border-[var(--border-primary)] bg-[var(--bg-secondary)] p-3">
          <p className="text-[10px] uppercase tracking-wider font-semibold text-[var(--text-muted)]">Admins</p>
          <p className="mt-1 text-xl font-bold text-[var(--text-primary)]">{entries ? summary.uniqueAdmins : '—'}</p>
        </div>
        <div className="rounded-xl border border-[var(--border-primary)] bg-[var(--bg-secondary)] p-3 col-span-2 lg:col-span-1">
          <p className="text-[10px] uppercase tracking-wider font-semibold text-[var(--text-muted)]">Window</p>
          <p className="mt-1 text-sm font-semibold text-[var(--text-primary)] truncate">{summary.windowLabel}</p>
        </div>
      </div>

      <div className="flex flex-col gap-3">
        <form
          onSubmit={(e) => { e.preventDefault(); load(actionFilter); }}
          className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2"
        >
          <div className="relative flex-1">
            <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-[var(--text-muted)]" />
            <input
              type="text"
              value={actionFilter}
              onChange={(e) => setActionFilter(e.target.value)}
              placeholder="Filter by action (e.g. user:ban, agent:kill)"
              className="w-full pl-9 pr-3 py-2 rounded-lg bg-[var(--bg-secondary)] border border-[var(--border-primary)] text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none focus:border-[var(--color-accent)]/50"
            />
          </div>
          <div className="flex gap-2">
            <button type="submit" className="btn-secondary text-xs px-3 py-2 flex-1 sm:flex-none">Apply</button>
            <button
              type="button"
              onClick={() => { setActionFilter(''); load(); }}
              className="btn-secondary text-xs px-3 py-2 flex-1 sm:flex-none"
            >
              Clear
            </button>
            <button onClick={() => load(actionFilter)} disabled={loading} type="button" className="btn-secondary text-xs px-3 py-2 flex-1 sm:flex-none whitespace-nowrap">
              <RefreshCw size={12} className={loading ? 'animate-spin' : ''} />
              Refresh
            </button>
          </div>
        </form>

        <div className="flex gap-2 overflow-x-auto pb-1">
          {quickFilters.map((filter) => (
            <button
              key={filter}
              onClick={() => { setActionFilter(filter); load(filter); }}
              className={`px-3 py-1.5 rounded-lg border text-[11px] font-mono whitespace-nowrap transition-colors ${
                actionFilter === filter
                  ? 'border-[var(--color-accent)]/40 bg-[var(--color-accent)]/15 text-[var(--color-accent)]'
                  : 'border-[var(--border-primary)] bg-[var(--bg-secondary)] text-[var(--text-muted)] hover:text-[var(--text-primary)]'
              }`}
            >
              {filter}
            </button>
          ))}
        </div>
      </div>

      {error && (
        <div className="p-3 rounded-xl bg-red-500/10 border border-red-500/20 text-xs text-red-400 flex items-center gap-2">
          <AlertTriangle size={14} />
          {error}
        </div>
      )}

      <div className="rounded-xl border border-[var(--border-primary)] bg-[var(--bg-secondary)] overflow-hidden">
        {entries == null ? (
          <div className="p-4 space-y-2">
            <div className="h-5 rounded shimmer" />
            <div className="h-5 rounded w-5/6 shimmer" />
            <div className="h-5 rounded w-3/4 shimmer" />
          </div>
        ) : entries.length === 0 ? (
          <div className="p-6 text-xs text-[var(--text-muted)] text-center">No audit entries match this filter.</div>
        ) : (
          <div className="divide-y divide-[var(--border-primary)]/40">
            {entries.map((entry, i) => {
              const isExpanded = expandedIdx === i;
              const detailPairs = Object.entries(entry.details ?? {});
              const visibleDetails = isExpanded ? detailPairs : detailPairs.slice(0, 4);
              const hasDetails = detailPairs.length > 0;
              return (
                <article key={`${entry.ts}-${i}`} className="p-3 sm:p-4 hover:bg-[var(--bg-card)]/30 transition-colors">
                  <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className={`inline-flex items-center px-2 py-1 rounded-lg border text-[11px] font-semibold ${auditActionTone(entry.action)}`}>
                          {auditActionLabel(entry.action)}
                        </span>
                        <code className="text-[10px] font-mono text-[var(--text-muted)]">{entry.action}</code>
                      </div>
                      <div className="mt-2 flex flex-col sm:flex-row sm:items-center gap-1 sm:gap-3 text-[11px] text-[var(--text-muted)]">
                        <span className="font-mono">{new Date(entry.ts).toLocaleString()}</span>
                        <span className="truncate">
                          Admin: {entry.adminEmail ?? <code className="font-mono">{entry.adminId.slice(0, 8)}...</code>}
                        </span>
                      </div>
                    </div>

                    {hasDetails && (
                      <button
                        onClick={() => setExpandedIdx(isExpanded ? null : i)}
                        className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-[var(--border-primary)] bg-[var(--bg-secondary)] px-2.5 py-1.5 text-[11px] text-[var(--text-muted)] hover:text-[var(--text-primary)] sm:self-start"
                      >
                        {isExpanded ? <ChevronDown size={12} /> : <ChevronRight size={12} />}
                        {isExpanded ? 'Collapse' : 'Details'}
                      </button>
                    )}
                  </div>

                  {hasDetails ? (
                    <div className="mt-3 grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {visibleDetails.map(([key, value]) => (
                        <div key={key} className="rounded-lg border border-[var(--border-primary)]/60 bg-[var(--bg-card)]/60 px-3 py-2 min-w-0">
                          <p className="text-[10px] uppercase tracking-wider font-semibold text-[var(--text-muted)] truncate">{key}</p>
                          <p className="mt-1 text-xs text-[var(--text-primary)] font-mono break-words">{formatAuditValue(value)}</p>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p className="mt-3 text-xs text-[var(--text-muted)]">No details recorded.</p>
                  )}

                  {hasDetails && detailPairs.length > visibleDetails.length && !isExpanded && (
                    <button
                      onClick={() => setExpandedIdx(i)}
                      className="mt-2 text-[11px] text-[var(--color-accent)] hover:text-[var(--text-primary)]"
                    >
                      Show {detailPairs.length - visibleDetails.length} more detail{detailPairs.length - visibleDetails.length === 1 ? '' : 's'}
                    </button>
                  )}

                  {isExpanded && hasDetails && (
                    <pre className="mt-3 max-h-72 overflow-auto rounded-lg border border-[var(--border-primary)] bg-[var(--bg-tertiary)]/40 p-3 text-[11px] text-[var(--text-secondary)]">
                      {JSON.stringify(entry.details, null, 2)}
                    </pre>
                  )}
                </article>
              );
            })}
          </div>
        )}
      </div>

      {entries && entries.length > 0 && (
        <div className="text-[10px] text-[var(--text-muted)] text-center">
          Showing {entries.length}{meta ? ` of ${meta.total}` : ''} entries · filter: {actionFilter || 'none'} · Redis list <code className="font-mono">admin:audit:log</code>
        </div>
      )}
    </div>
  );
}

export default function AdminPage() {
  const { isAuthenticated, isLoading: authLoading, user } = useAuth();

  const [stats, setStats] = useState<{
    androidModeration?: import("@/lib/api/types").AndroidModerationCost[] | null;
    surplusMedia?: import("@/lib/api/types").SurplusMediaCost[] | null;
    veniceBilling?: import("@/lib/api/types").VeniceBillingStatus | null;
    veniceRetirements?: import("@/lib/api/types").VeniceRetirementReport | null;
    totalUsers: number;
    totalAgents: number;
    activeAgents: number;
    totalFeaturesUnlocked: number;
    totalPayments: number;
    totalRevenueUsd: number;
    totalMessages: number;
    newUsersLast7d: number;
    newUsersToday?: number;
    newAgentsToday?: number;
    revenueToday?: number;
    revenueWeek?: number;
    frameworkDistribution?: Record<string, number>;
    tierBreakdown?: Record<string, number>;
  } | null>(null);
  const [agents, setAgents] = useState<AdminAgent[]>([]);
  const [users, setUsers] = useState<AdminUserRow[]>([]);
  const [tickets, setTickets] = useState<Array<{
    id: string;
    subject: string;
    category: string;
    priority: string;
    status: string;
    userUsername: string;
    userEmail: string;
    userWallet: string | null;
    agentName: string | null;
    messages: Array<{ role: string; content: string; timestamp: string }>;
    createdAt: string;
    updatedAt: string;
  }>>([]);
  const [liveStats, setLiveStats] = useState<{
    onlineUsers: number;
    pageViewsToday: number;
    uniqueVisitors: number;
    timestamp: string;
  } | null>(null);
  const [extras, setExtras] = useState<AdminOverviewExtras | null>(null);
  const [loading, setLoading] = useState(false);
  const [loadingMoreAgents, setLoadingMoreAgents] = useState(false);
  const [agentsPagination, setAgentsPagination] = useState<{ total: number; hasMore: boolean }>({ total: 0, hasMore: false });
  const [error, setError] = useState<string | null>(null);

  const [activeTab, setActiveTab] = useState<'overview' | 'agents' | 'users' | 'tickets' | 'purchases' | 'health' | 'analytics' | 'egress' | 'audit'>(() => {
    if (typeof window === 'undefined') return 'overview';
    const params = new URLSearchParams(window.location.search);
    const t = params.get('tab');
    if (t === 'overview' || t === 'agents' || t === 'users' || t === 'tickets' || t === 'purchases' || t === 'health' || t === 'analytics' || t === 'egress' || t === 'audit') return t;
    return 'overview';
  });
  const [payments, setPayments] = useState<AdminPayment[]>([]);
  const [paymentsLoading, setPaymentsLoading] = useState(false);
  const [annualOnly, setAnnualOnly] = useState(false);
  const [paymentStatusFilter, setPaymentStatusFilter] = useState<'all' | 'confirmed' | 'failed' | 'pending' | 'refunded'>('all');
  const [ticketFilter, setTicketFilter] = useState<'all' | 'open' | 'in_progress' | 'resolved'>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [userSearchQuery, setUserSearchQuery] = useState('');
  const [userTierFilter, setUserTierFilter] = useState<string>('all');
  const [accountKindFilter, setAccountKindFilter] = useState('all');
  const [userSortBy, setUserSortBy] = useState<'createdAt' | 'agentCount' | 'paymentCount' | 'aiCreditsBalance' | 'referralGivenCount'>('createdAt');
  const [userSortDir, setUserSortDir] = useState<'asc' | 'desc'>('desc');
  const [frameworkFilter, setFrameworkFilter] = useState<string>('all');

  // Action in-progress tracking
  const [actionInProgress, setActionInProgress] = useState<Record<string, string>>({});

  // Health monitoring state
  const [health, setHealth] = useState<AdminHealthResponse | null>(null);
  const [healthLoading, setHealthLoading] = useState(false);

  // ── User detail slide-over ─────────────────────────────────
  type UserDetail = AdminAccountState & {
    id: string; email: string; username: string; walletAddress: string | null;
    tier: string; isAdmin: boolean; aiCreditsBalance: number; emailVerified: boolean;
    createdAt: string;
    features: Array<{ id: string; featureKey: string; type: string; expiresAt: string | null; createdAt: string; txSignature: string; usdPrice: number }>;
    payments: Array<{ id: string; paymentToken: string | null; featureKey: string; usdAmount: number | null; originalAmount?: number | string | null; originalCurrency?: string | null; txSignature: string; status: string; createdAt: string; agentId: string | null }>;
    agents: Array<{ id: string; name: string; framework: string; status: string; createdAt: string }>;
    referralReceived: AdminUserReferralReceived | null;
    referralsGiven: AdminUserReferralGiven[];
    referralCreditGrants: AdminReferralCreditGrant[];
  };

  const [selectedUserId, setSelectedUserId] = useState<string | null>(null);
  const [userDetail, setUserDetail] = useState<UserDetail | null>(null);
  const [userDetailLoading, setUserDetailLoading] = useState(false);

  const isAdmin = user?.isAdmin ?? false;

  // ── Fetch data ─────────────────────────────────────────────
  useEffect(() => {
    if (!isAuthenticated || !isAdmin) return;

    setLoading(true);
    setError(null);

    Promise.all([api.adminGetStats(), api.adminGetAgents(50), api.adminGetUsers(), api.adminGetTickets()])
      .then(([statsRes, agentsRes, usersRes, ticketsRes]) => {
        setLoading(false);
        if (statsRes.success) setStats(statsRes.data);
        else setError(statsRes.error);

        if (agentsRes.success) {
          const agentsData = (agentsRes.data);
          setAgents(Array.isArray(agentsData) ? agentsData : agentsData.agents ?? []);
          if (agentsData.pagination) {
            setAgentsPagination({ total: agentsData.pagination.total, hasMore: agentsData.pagination.hasMore });
          }
        } else setError((prev) => prev ?? agentsRes.error);

        if (usersRes.success) setUsers(Array.isArray(usersRes.data) ? usersRes.data : usersRes.data.users ?? []);
        else setError((prev) => prev ?? usersRes.error);

        if (ticketsRes.success) setTickets(ticketsRes.data.tickets ?? []);
      })
      .catch(() => {
        setLoading(false);
        setError('Failed to load admin data');
      });
  }, [isAuthenticated, isAdmin]);

  // ── Live stats (online users, page views) — auto-refresh 30s ──
  useEffect(() => {
    if (!isAuthenticated || !isAdmin) return;
    let cancelled = false;
    async function fetchLive() {
      try {
        const res = await api.adminGetLiveStats();
        if (!cancelled && res.success) setLiveStats(res.data);
      } catch { /* swallow */ }
    }
    fetchLive();
    const interval = setInterval(fetchLive, 30_000);
    return () => { cancelled = true; clearInterval(interval); };
  }, [isAuthenticated, isAdmin]);

  // ── Overview extras (revenue by rail, founding slots, etc.) — auto-refresh 60s ──
  useEffect(() => {
    if (!isAuthenticated || !isAdmin) return;
    let cancelled = false;
    async function load() {
      try {
        const res = await api.adminGetOverviewExtras();
        if (!cancelled && res.success) setExtras(res.data);
      } catch (e) {
        if (!cancelled) console.warn('overview-extras load failed', e);
      }
    }
    load();
    const t = setInterval(load, 60_000);
    return () => { cancelled = true; clearInterval(t); };
  }, [isAuthenticated, isAdmin]);

  // ── Fetch health data when Health tab is active ────────────
  useEffect(() => {
    if (!isAuthenticated || !isAdmin || activeTab !== 'health') return;

    async function fetchHealth() {
      setHealthLoading(true);
      const healthRes = await api.adminGetHealth();
      if (healthRes.success) setHealth(healthRes.data);
      setHealthLoading(false);
    }

    fetchHealth();
    const interval = setInterval(fetchHealth, 30000);
    return () => clearInterval(interval);
  }, [isAuthenticated, isAdmin, activeTab]);

  // ── Lazy-load payments when the Purchases tab is opened or filter changes ──
  useEffect(() => {
    if (!isAuthenticated || !isAdmin || activeTab !== 'purchases') return;
    let cancelled = false;
    async function load() {
      setPaymentsLoading(true);
      setPayments([]);
      try {
        const res = await api.adminGetPayments({ status: paymentStatusFilter, limit: 100, featureKey: annualOnly ? 'tier.founders_annual' : undefined });
        if (!cancelled && res.success) setPayments(res.data.payments ?? []);
      } catch (e) {
        if (!cancelled) console.warn('payments load failed', e);
      } finally {
        if (!cancelled) setPaymentsLoading(false);
      }
    }
    load();
    return () => { cancelled = true; };
  }, [isAuthenticated, isAdmin, activeTab, paymentStatusFilter, annualOnly]);

  // ── Load more agents ───────────────────────────────────────
  async function handleLoadMoreAgents() {
    setLoadingMoreAgents(true);
    const res = await api.adminGetAgents(50, agents.length);
    setLoadingMoreAgents(false);
    if (res.success) {
      const data = res.data;
      setAgents((prev) => [...prev, ...(data.agents ?? [])]);
      if (data.pagination) {
        setAgentsPagination({ total: data.pagination.total, hasMore: data.pagination.hasMore });
      }
    }
  }

  async function handleLoadAllAgents() {
    setLoadingMoreAgents(true);
    const res = await api.adminGetAgents(2000, 0);
    setLoadingMoreAgents(false);
    if (res.success) {
      const data = res.data;
      setAgents(data.agents ?? []);
      setAgentsPagination({ total: data.pagination?.total ?? 0, hasMore: false });
    }
  }

  // ── Filtered agents ────────────────────────────────────────
  const filteredAgents = useMemo(() => {
    let result = agents;

    if (statusFilter !== 'all') {
      result = result.filter((a) => a.status === statusFilter);
    }

    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      result = result.filter(
        (a) =>
          a.name.toLowerCase().includes(q) ||
          a.status.toLowerCase().includes(q) ||
          a.framework.toLowerCase().includes(q) ||
          (a.ownerUsername ?? a.ownerWallet ?? '').toLowerCase().includes(q)
      );
    }

    return result;
  }, [agents, statusFilter, searchQuery]);

  // ── Analytics computations ──────────────────────────────────
  const frameworkDistribution = useMemo(() => {
    // Prefer server-side stats (covers ALL agents) over client-side (paginated)
    const counts: Record<string, number> = stats?.frameworkDistribution ?? {};
    if (!stats?.frameworkDistribution) {
      agents.forEach((a) => {
        const fw = a.framework || 'openclaw';
        counts[fw] = (counts[fw] || 0) + 1;
      });
    }
    const total = Object.values(counts).reduce((s, c) => s + c, 0) || 1;
    return Object.entries(FRAMEWORK_META).map(([key, meta]) => ({
      key,
      label: meta.label,
      color: meta.color,
      count: counts[key] || 0,
      percent: Math.round(((counts[key] || 0) / total) * 100),
    }));
  }, [agents, stats]);

  const tierDistribution = useMemo(() => {
    // Prefer server-side tierBreakdown (covers ALL users) over client-side (paginated)
    const counts: Record<string, number> = stats?.tierBreakdown
      ? { ...stats.tierBreakdown }
      : { free: 0, starter: 0, pro: 0, business: 0, founders_annual: 0, founding_member: 0 };
    if (!stats?.tierBreakdown) {
      users.forEach((u) => {
        const t = (u.effectiveTier || u.tier || 'free').toLowerCase();
        counts[t] = (counts[t] || 0) + 1;
      });
    }
    const total = Object.values(counts).reduce((s, c) => s + c, 0) || 1;
    return [
      { key: 'free', label: 'Free', color: '#6B7280', count: counts.free ?? 0, percent: Math.round(((counts.free ?? 0) / total) * 100) },
      { key: 'starter', label: 'Starter', color: '#60A5FA', count: counts.starter ?? 0, percent: Math.round(((counts.starter ?? 0) / total) * 100) },
      { key: 'founders_annual', label: 'Founders Annual', color: '#22D3EE', count: counts.founders_annual ?? 0, percent: Math.round(((counts.founders_annual ?? 0) / total) * 100) },
      { key: 'founding_member', label: 'Founding Lifetime', color: '#A78BFA', count: counts.founding_member ?? 0, percent: Math.round(((counts.founding_member ?? 0) / total) * 100) },
      { key: 'pro', label: 'Pro', color: '#FBBF24', count: counts.pro ?? 0, percent: Math.round(((counts.pro ?? 0) / total) * 100) },
      { key: 'business', label: 'Business', color: '#F472B6', count: counts.business ?? 0, percent: Math.round(((counts.business ?? 0) / total) * 100) },
    ];
  }, [users, stats]);

  const recentAgents = useMemo(() => agents.slice(0, 10), [agents]);
  const recentUsers = useMemo(() => users.slice(0, 10), [users]);

  // ── Filtered + sorted users ────────────────────────────────
  const filteredUsers = useMemo(() => {
    let result = users;

    if (accountKindFilter !== 'all') {
      result = result.filter(u => accountKindFilter === 'registered'
        ? u.accountKind !== 'ios_guest'
        : u.accountKind === 'ios_guest' && (accountKindFilter !== 'linked' || u.guestState === 'linked'));
    }
    if (userTierFilter !== 'all') {
      result = result.filter((u) => (u.effectiveTier ?? u.tier) === userTierFilter);
    }

    if (userSearchQuery.trim()) {
      const q = userSearchQuery.toLowerCase();
      result = result.filter(
        (u) =>
          u.username.toLowerCase().includes(q) ||
          u.email.toLowerCase().includes(q) ||
          (u.walletAddress ?? '').toLowerCase().includes(q) ||
          (u.referredBy?.referrerEmail ?? '').toLowerCase().includes(q) ||
          (u.referredBy?.referrerUsername ?? '').toLowerCase().includes(q) ||
          (u.referredBy?.flagReason ?? '').toLowerCase().includes(q)
      );
    }

    result = [...result].sort((a, b) => {
      const dir = userSortDir === 'asc' ? 1 : -1;
      if (userSortBy === 'createdAt') return dir * (new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime());
      if (userSortBy === 'agentCount') return dir * (a.agentCount - b.agentCount);
      if (userSortBy === 'paymentCount') return dir * (a.paymentCount - b.paymentCount);
      if (userSortBy === 'aiCreditsBalance') return dir * (a.aiCreditsBalance - b.aiCreditsBalance);
      if (userSortBy === 'referralGivenCount') return dir * ((a.referralGivenCount ?? 0) - (b.referralGivenCount ?? 0));
      return 0;
    });

    return result;
  }, [users, userTierFilter, accountKindFilter, userSearchQuery, userSortBy, userSortDir]);

  // ── Filtered agents with framework filter ──────────────────
  const frameworkFilteredAgents = useMemo(() => {
    if (frameworkFilter === 'all') return filteredAgents;
    return filteredAgents.filter((a) => a.framework === frameworkFilter);
  }, [filteredAgents, frameworkFilter]);

  // ── Action handlers ────────────────────────────────────────
  async function handleKill(agentId: string) {
    if (!confirm('Force-kill this agent? This will remove its container and set status to killed.')) return;

    setActionInProgress((prev) => ({ ...prev, [agentId]: 'kill' }));
    const res = await api.adminKillAgent(agentId);
    setActionInProgress((prev) => {
      const next = { ...prev };
      delete next[agentId];
      return next;
    });

    if (res.success) {
      setAgents((prev) =>
        prev.map((a) => (a.id === agentId ? { ...a, status: 'killed', containerId: null } : a))
      );
      if (stats) setStats({ ...stats, activeAgents: Math.max(0, stats.activeAgents - 1) });
    } else {
      alert(`Kill failed: ${res.error}`);
    }
  }

  async function handlePause(agentId: string) {
    if (!confirm('Pause this agent? This will stop its container.')) return;

    setActionInProgress((prev) => ({ ...prev, [agentId]: 'pause' }));
    const res = await api.adminPauseAgent(agentId);
    setActionInProgress((prev) => {
      const next = { ...prev };
      delete next[agentId];
      return next;
    });

    if (res.success) {
      setAgents((prev) =>
        prev.map((a) => (a.id === agentId ? { ...a, status: 'paused' } : a))
      );
      if (stats) setStats({ ...stats, activeAgents: Math.max(0, stats.activeAgents - 1) });
    } else {
      alert(`Pause failed: ${res.error}`);
    }
  }

  async function handleRefresh() {
    setLoading(true);
    setError(null);
    const [statsRes, agentsRes, usersRes, ticketsRes] = await Promise.all([api.adminGetStats(), api.adminGetAgents(), api.adminGetUsers(), api.adminGetTickets()]);
    setLoading(false);
    if (statsRes.success) setStats(statsRes.data);
    if (agentsRes.success) setAgents(Array.isArray(agentsRes.data) ? agentsRes.data : agentsRes.data.agents ?? []);
    if (usersRes.success) setUsers(Array.isArray(usersRes.data) ? usersRes.data : usersRes.data.users ?? []);
    if (ticketsRes.success) setTickets(ticketsRes.data.tickets ?? []);
  }

  async function handleBanUser(userId: string) {
    const u = users.find((x) => x.id === userId);
    if (!u) return;
    const isBanned = u.tier === 'banned';
    if (!confirm(isBanned ? `Unban user "${u.username}"?` : `Ban user "${u.username}"? This will set their tier to banned.`)) return;

    const res = isBanned ? await api.adminUnbanUser(userId) : await api.adminBanUser(userId);
    if (res.success) {
      setUsers((prev) =>
        prev.map((x) => (x.id === userId ? { ...x, tier: isBanned ? 'free' : 'banned' } : x))
      );
      if (userDetail?.id === userId) {
        setUserDetail((prev) => prev ? { ...prev, tier: isBanned ? 'free' : 'banned' } : prev);
      }
    } else {
      alert(`Failed: ${res.error ?? 'Unknown error'}`);
    }
  }

  async function handleReferralReview(referralId: string, action: 'approve' | 'unflag') {
    const actionKey = `referral:${referralId}`;
    if (actionInProgress[actionKey]) return;
    setActionInProgress((prev) => ({ ...prev, [actionKey]: action }));
    try {
      const res = action === 'approve'
        ? await api.adminApproveReferral(referralId)
        : await api.adminUnflagReferral(referralId);
      if (!res.success) {
        alert(`${action === 'approve' ? 'Approve' : 'Unflag'} referral failed: ${res.error ?? 'Unknown error'}`);
        return;
      }

      setUsers((prev) =>
        prev.map((u) =>
          u.referredBy?.referralId === referralId
            ? {
                ...u,
                referredBy: {
                  ...u.referredBy,
                  isFlagged: false,
                  flagReason: null,
                },
              }
            : u,
        ),
      );
      setUserDetail((prev) => {
        if (!prev) return prev;
        return {
          ...prev,
          referralReceived:
            prev.referralReceived?.id === referralId
              ? { ...prev.referralReceived, isFlagged: false, flagReason: null }
              : prev.referralReceived,
          referralsGiven: prev.referralsGiven.map((r) =>
            r.id === referralId ? { ...r, isFlagged: false, flagReason: null } : r,
          ),
        };
      });
    } finally {
      setActionInProgress((prev) => {
        const next = { ...prev };
        delete next[actionKey];
        return next;
      });
    }
  }

  async function handleApproveReferral(referralId: string) {
    return handleReferralReview(referralId, 'approve');
  }

  async function handleUnflagReferral(referralId: string) {
    return handleReferralReview(referralId, 'unflag');
  }

  async function handleUpdateTicketStatus(ticketId: string, status: string) {
    try {
      const res = await api.adminUpdateTicketStatus(ticketId, status);
      if (res.success) {
        setTickets(prev => prev.map(t => t.id === ticketId ? { ...t, status } : t));
      } else {
        alert(`Failed to update status: ${res.error ?? 'Unknown error'}`);
      }
    } catch (e) {
      alert(`Error: ${(e as Error).message}`);
    }
  }

  async function loadUserDetail(userId: string) {
    setSelectedUserId(userId);
    setUserDetailLoading(true);
    const API_BASE = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:3001';
    try {
      const res = await fetch(`${API_BASE}/admin/users/${userId}`, {
        credentials: 'include',
      });
      const json = await res.json();
      if (json.success) {
        setUserDetail({
          ...json.data,
          referralReceived: json.data.referralReceived ?? null,
          referralsGiven: json.data.referralsGiven ?? [],
          referralCreditGrants: json.data.referralCreditGrants ?? [],
        });
      }
    } finally {
      setUserDetailLoading(false);
    }
  }

  if (authLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="text-center">
          <div className="w-12 h-12 rounded-full border-2 border-[var(--color-accent)] border-t-transparent animate-spin mx-auto mb-4" />
          <p className="text-[var(--text-secondary)]">Authenticating...</p>
        </div>
      </div>
    );
  }

  if (!isAuthenticated) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <motion.div
          className="text-center max-w-md px-4"
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4 }}
        >
          <div className="w-20 h-20 rounded-2xl bg-[var(--color-accent)]/15 flex items-center justify-center mx-auto mb-6">
            <Zap size={40} className="text-[var(--color-accent)]" />
          </div>
          <h1 className="text-2xl font-bold mb-3 text-[var(--text-primary)]">
            Sign In Required
          </h1>
          <p className="mb-8 text-sm text-[var(--text-secondary)]">
            Sign in to your account to access admin controls.
          </p>
          <Link href="/login" className="btn-primary px-8 py-3 inline-block">
            Sign In
          </Link>
        </motion.div>
      </div>
    );
  }

  // ── Not admin ──────────────────────────────────────────────
  if (!isAdmin) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <motion.div
          className="text-center max-w-md px-4"
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4 }}
        >
          <div className="w-20 h-20 rounded-2xl bg-red-500/15 flex items-center justify-center mx-auto mb-6">
            <AlertTriangle size={40} className="text-red-400" />
          </div>
          <h1 className="text-2xl font-bold mb-3 text-[var(--text-primary)]">
            Access Denied
          </h1>
          <p className="mb-4 text-sm text-[var(--text-secondary)]">
            Your account does not have admin privileges.
          </p>
        </motion.div>
      </div>
    );
  }

  // ── Loading state ──────────────────────────────────────────
  if (loading && !stats) {
    return (
      <div className="min-h-screen p-4 sm:p-6 lg:p-10">
        <div className="max-w-7xl mx-auto space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            {[1, 2, 3].map((i) => (
              <div key={i} className="card glass-noise p-5 animate-pulse">
                <div className="h-4 rounded w-24 mb-4 shimmer" />
                <div className="h-8 rounded w-16 shimmer" />
              </div>
            ))}
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
            {[1, 2, 3, 4].map((i) => (
              <div key={i} className="card glass-noise p-5 animate-pulse">
                <div className="h-4 rounded w-24 mb-4 shimmer" />
                <div className="h-8 rounded w-16 shimmer" />
              </div>
            ))}
          </div>
          <div className="card glass-noise p-5 animate-pulse">
            <div className="h-6 rounded w-40 mb-6 shimmer" />
            {[1, 2, 3, 4, 5].map((i) => (
              <div key={i} className="h-12 rounded mb-2 shimmer" />
            ))}
          </div>
        </div>
      </div>
    );
  }

  // ── Main admin dashboard ───────────────────────────────────
  return (
    <motion.div
      className="min-h-screen w-full max-w-full overflow-x-hidden p-4 sm:p-6 lg:p-10"
      variants={pageVariants}
      initial="hidden"
      animate="visible"
    >
      <div className="mx-auto w-full max-w-7xl space-y-6">
        {/* ── Header ────────────────────────────────────────── */}
        <motion.div
          className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-4"
          variants={cardVariants}
        >
          <div>
            <p className="mb-2 text-[11px] font-semibold uppercase tracking-[0.2em] text-[var(--text-muted)]">Internal</p>
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-[var(--text-primary)]" style={{ fontFamily: 'var(--font-display), system-ui, sans-serif' }}>
              Admin console
            </h1>
            <p className="text-sm mt-2 text-[var(--text-secondary)]">
              Operations, billing, agents, health, and audit controls.
            </p>
          </div>

          <div className="flex w-full flex-col gap-2 sm:w-auto sm:flex-row">
            <button
              onClick={handleRefresh}
              disabled={loading}
              className="btn-secondary justify-center text-sm"
            >
              <RefreshCw size={14} className={loading ? 'animate-spin' : ''} />
              Refresh
            </button>
          </div>
        </motion.div>

        <motion.div className="card glass-noise min-w-0 p-2 sm:p-3" variants={cardVariants}>
          <div
            className="grid grid-cols-2 gap-1 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-7"
            aria-label="Admin sections"
          >
            {(['overview', 'agents', 'users', 'tickets', 'purchases', 'health', 'analytics', 'egress', 'audit'] as const).map((tab) => {
              const tabIcons: Record<string, LucideIcon> = { overview: BarChart3, agents: Bot, users: Users, tickets: Ticket, purchases: DollarSign, health: HeartPulse, analytics: TrendingUp, egress: Network, audit: ScrollText };
              const TabIcon = tabIcons[tab] ?? BarChart3;
              const tabLabels: Record<string, string> = { overview: 'Overview', agents: `Agents (${agentsPagination.total || agents.length})`, users: `Users (${users.length})`, tickets: `Tickets${tickets.length ? ` (${tickets.length})` : ''}`, purchases: 'Purchases', health: 'Health', analytics: 'Analytics', egress: 'Egress', audit: 'Audit Log' };
              return (
                <button
                  key={tab}
                  onClick={() => {
                    setActiveTab(tab);
                    if (typeof window !== 'undefined') {
                      const params = new URLSearchParams(window.location.search);
                      params.set('tab', tab);
                      // Reset sub-tab param when switching top-level tab.
                      window.history.replaceState(null, '', `${window.location.pathname}?${params.toString()}`);
                    }
                  }}
                  className={`flex min-w-0 items-center justify-center gap-1.5 rounded-lg px-2.5 py-2 text-xs font-semibold transition-all duration-150 sm:text-sm ${
                    activeTab === tab
                      ? 'bg-[var(--color-accent)]/18 text-[var(--text-primary)] shadow-[inset_0_0_0_1px_var(--border-default)]'
                      : 'text-[var(--text-muted)] hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  <TabIcon className="h-3.5 w-3.5 flex-shrink-0" aria-hidden />
                  <span className="truncate">{tabLabels[tab]}</span>
                </button>
              );
            })}
          </div>
        </motion.div>

        {activeTab === 'overview' && (
          <>
            {stats && (
              <VeniceBilling
                key={stats.veniceBilling?.reportId}
                status={stats.veniceBilling}
                onReviewed={(billing) => setStats((current) =>
                  current && current.veniceBilling?.reportId === stats.veniceBilling?.reportId
                    ? { ...current, veniceBilling: billing }
                    : current
                )}
              />
            )}
            {stats?.surplusMedia && (
              <section className="card glass-noise p-4 sm:p-5">
                <h3 className="font-semibold">Surplus · Canvas costs · last 7 days</h3>
                <p className="mt-1 text-xs text-[var(--text-muted)]">
                  Completed Hatcher jobs with receipts. The Venice comparison excludes credit markup and jobs without a receipt.
                </p>
                <div className="overflow-x-auto mt-3">
                  <table className="w-full text-right text-sm tabular-nums whitespace-nowrap">
                    <thead className="text-xs text-[var(--text-muted)]">
                      <tr><th className="text-left">Media</th><th>Receipts</th><th>Surplus</th><th>Venice</th><th>Difference</th><th>Missing receipts</th></tr>
                    </thead>
                    <tbody>
                      {stats.surplusMedia.map(row => (
                        <tr key={row.category} className="border-t border-[var(--border-default)]">
                          <th className="py-2 text-left capitalize">{row.category}</th>
                          <td>{row.settled}</td>
                          <td className="pl-4">${row.spent.toFixed(6)}</td>
                          <td className="pl-4">${row.tariff.toFixed(6)}</td>
                          <td className="pl-4">{row.tariff > 0 ? ((row.spent / row.tariff - 1) * 100).toFixed(1) + '%' : '—'}</td>
                          <td>{row.missing}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                  {!stats.surplusMedia.length && <p className="mt-2 text-sm">No completed Canvas jobs via Surplus yet.</p>}
                </div>
              </section>
            )}
            {stats?.androidModeration && (
              <section className="card glass-noise p-4 sm:p-5">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <h3 className="font-semibold">Android moderation · 7 calendar days (UTC)</h3>
                  <span className="font-semibold tabular-nums">
                    ${stats.androidModeration.reduce((sum, row) => sum + row.spent, 0).toFixed(6)} confirmed
                  </span>
                </div>
                <p className="mt-1 text-xs text-[var(--text-muted)]">
                  Hatcher covers these checks. Reused decisions include shared requests and cache hits.
                  Costs exclude calls without receipts. Tracking began January 1, 2027.
                </p>
                <div className="mt-3 overflow-x-auto">
                  <table className="w-full whitespace-nowrap text-right text-sm tabular-nums">
                    <thead className="text-xs text-[var(--text-muted)]">
                      <tr>
                        <th className="text-left">Content</th>
                        {["Provider calls", "Blocked", "Errors", "Reused", "Missing receipts", "Cost"].map(label => (
                          <th key={label} className="pl-4">{label}</th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {stats.androidModeration.map(row => (
                        <tr key={row.kind} className="border-t border-[var(--border-default)]">
                          <th scope="row" className="py-2 text-left capitalize">{row.kind}</th>
                          <td>{row.calls}</td>
                          <td>{row.blocked}</td>
                          <td>{row.errors}</td>
                          <td>{row.reused}</td>
                          <td>{row.missing}</td>
                          <td className="pl-4">${row.spent.toFixed(6)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </section>
            )}
            {stats && <VeniceRetirements report={stats.veniceRetirements} />}
            {/* ── Live Activity (real-time, refreshes every 30s) ──── */}
            {liveStats && (
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <motion.div className="card glass-noise p-4 sm:p-5 border-emerald-500/20" variants={cardVariants}>
                  <div className="flex items-start justify-between">
                    <div>
                      <span className="text-[10px] uppercase tracking-wider font-semibold text-[var(--text-muted)] flex items-center gap-1.5">
                        <span className="relative flex h-2 w-2">
                          <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75" />
                          <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-400" />
                        </span>
                        Online Now
                      </span>
                      <span className="text-2xl sm:text-3xl font-bold text-emerald-400 block mt-1">{liveStats.onlineUsers}</span>
                    </div>
                    <div className="w-10 h-10 rounded-xl bg-emerald-500/15 flex items-center justify-center">
                      <Radio className="w-5 h-5 text-emerald-400" />
                    </div>
                  </div>
                </motion.div>
                <motion.div className="card glass-noise p-4 sm:p-5" variants={cardVariants}>
                  <div className="flex items-start justify-between">
                    <div>
                      <span className="text-[10px] uppercase tracking-wider font-semibold text-[var(--text-muted)]">Page Views Today</span>
                      <span className="text-2xl sm:text-3xl font-bold text-[var(--text-primary)] block mt-1">{liveStats.pageViewsToday.toLocaleString()}</span>
                    </div>
                    <div className="w-10 h-10 rounded-xl bg-cyan-500/15 flex items-center justify-center">
                      <Eye className="w-5 h-5 text-cyan-400" />
                    </div>
                  </div>
                </motion.div>
                <motion.div className="card glass-noise p-4 sm:p-5" variants={cardVariants}>
                  <div className="flex items-start justify-between">
                    <div>
                      <span className="text-[10px] uppercase tracking-wider font-semibold text-[var(--text-muted)]">Unique Visitors</span>
                      <span className="text-2xl sm:text-3xl font-bold text-[var(--text-primary)] block mt-1">{liveStats.uniqueVisitors.toLocaleString()}</span>
                    </div>
                    <div className="w-10 h-10 rounded-xl bg-violet-500/15 flex items-center justify-center">
                      <Globe className="w-5 h-5 text-violet-400" />
                    </div>
                  </div>
                </motion.div>
              </div>
            )}

            {/* ── Overview Extras Cards ───────────────────────────── */}
            {extras && (
              <motion.div
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-3 mt-4"
              >
                <div className="p-4 rounded-xl border border-[var(--border-primary)] bg-[var(--bg-secondary)]">
                  <div className="flex items-center gap-2 mb-2">
                    <PieChart size={14} className="text-[#FBBF24]" />
                    <span className="text-[10px] uppercase tracking-wider font-semibold text-[var(--text-muted)]">Revenue by Rail</span>
                  </div>
                  <ResponsiveContainer width="100%" height={120}>
                    <RePieChart>
                      <Pie
                        data={Object.entries(extras.revenueByRail)
                          .filter(([, v]) => v.usd > 0)
                          .map(([name, v]) => ({ name, value: v.usd, txs: v.txs }))}
                        dataKey="value"
                        nameKey="name"
                        innerRadius={28}
                        outerRadius={50}
                      >
                        {Object.entries(extras.revenueByRail).filter(([, v]) => v.usd > 0).map(([rail], i) => (
                          <Cell key={rail} fill={['#9945FF', '#2775CA', '#FBBF24', '#635BFF', '#4ADE80', '#38BDF8', '#FB7185', '#C084FC', '#F97316', '#A3E635', '#2DD4BF'][i % 11]} />
                        ))}
                      </Pie>
                      <ReTooltip
                        formatter={((v: unknown, _n: unknown, p: { payload: { name: string; txs: number } }) =>
                          [`$${(v as number).toFixed(2)} (${p.payload.txs} txs)`, p.payload.name]) as (v: unknown, n: unknown, p: object) => [string, string]}
                      />
                    </RePieChart>
                  </ResponsiveContainer>
                  {(extras.revenueByCurrency?.length ?? 0) > 0 && <div className="mt-2 border-t border-[var(--border-primary)] pt-2 text-xs">
                    <div className="font-medium">Google Play · customer payments</div>
                    {extras.revenueByCurrency!.map(row => <div key={row.currency} className="mt-1">{new Intl.NumberFormat('en-US', { style: 'currency', currency: row.currency }).format(row.amount)} · {row.payments} payments</div>)}
                    <p className="mt-1 text-[var(--text-muted)]">Before Google fees and taxes. Non-USD payments are shown separately and excluded from USD totals.</p>
                  </div>}
                </div>

                <div className="p-4 rounded-xl border border-[var(--border-primary)] bg-[var(--bg-secondary)]">
                  <div className="flex items-center gap-2 mb-2">
                    <Flame size={14} className="text-[#A78BFA]" />
                    <span className="text-[10px] uppercase tracking-wider font-semibold text-[var(--text-muted)]">Founding Lifetime · Available</span>
                  </div>
                  <div className="text-2xl font-bold text-[var(--text-primary)]">
                    {extras.foundingSlots.remaining} <span className="text-base text-[var(--text-muted)]">/ {extras.foundingSlots.max}</span>
                  </div>
                  <div className="text-[11px] text-[var(--text-muted)] mt-1">{extras.foundingSlots.taken} taken</div>
                  <div className="mt-2 h-1.5 rounded-full bg-[var(--bg-tertiary)] overflow-hidden">
                    <div
                      className="h-full bg-[#A78BFA]"
                      style={{ width: `${(extras.foundingSlots.taken / extras.foundingSlots.max) * 100}%` }}
                    />
                  </div>
                </div>

                {extras.foundersAnnual && (
                  <button type="button" onClick={() => { setAnnualOnly(true); setPaymentStatusFilter('all'); setActiveTab('purchases'); }}
                    className="text-left p-4 rounded-xl border border-[var(--border-primary)] bg-[var(--bg-secondary)] hover:border-cyan-400">
                    <div className="text-[10px] uppercase tracking-wider font-semibold text-cyan-500">Founders Annual</div>
                    <div className="text-2xl font-bold mt-2">{extras.foundersAnnual.remaining} <span className="text-sm text-[var(--text-muted)]">/ {extras.foundersAnnual.maxSlots} available</span></div>
                    <div className="text-xs mt-1 text-[var(--text-muted)]">{extras.foundersAnnual.claimed} claimed · {extras.foundersAnnual.reserved} reserved</div>
                    <div className="text-xs mt-3 text-[var(--color-accent)]">View payments →</div>
                  </button>
                )}
                <div className="p-4 rounded-xl border border-[var(--border-primary)] bg-[var(--bg-secondary)]">
                  <div className="flex items-center gap-2 mb-2">
                    <PiggyBank size={14} className="text-[#34D399]" />
                    <span className="text-[10px] uppercase tracking-wider font-semibold text-[var(--text-muted)]">Active Paying Users</span>
                  </div>
                  <div className="text-2xl font-bold text-[var(--text-primary)]">{extras.activePayingUsers.toLocaleString()}</div>
                  <div className="text-[11px] text-[var(--text-muted)] mt-1">active features</div>
                </div>

                <div className="p-4 rounded-xl border border-[var(--border-primary)] bg-[var(--bg-secondary)]">
                  <div className="flex items-center gap-2 mb-2">
                    <TrendingUp size={14} className="text-[#FBBF24]" />
                    <span className="text-[10px] uppercase tracking-wider font-semibold text-[var(--text-muted)]">Revenue 30d</span>
                  </div>
                  <div className="text-base font-bold text-[var(--text-primary)]">
                    <span className="text-[#34D399]">${extras.revenueNewVsRenewal30d.newUsd.toFixed(0)}</span>
                    <span className="text-[var(--text-muted)] text-xs"> new</span>
                  </div>
                  <div className="text-base font-bold text-[var(--text-primary)]">
                    <span className="text-[#60A5FA]">${extras.revenueNewVsRenewal30d.renewalUsd.toFixed(0)}</span>
                    <span className="text-[var(--text-muted)] text-xs"> renewal</span>
                  </div>
                </div>

                <div className="p-4 rounded-xl border border-[var(--border-primary)] bg-[var(--bg-secondary)]">
                  <div className="flex items-center gap-2 mb-2">
                    <Clock size={14} className="text-[#F472B6]" />
                    <span className="text-[10px] uppercase tracking-wider font-semibold text-[var(--text-muted)]">Expiring 7d</span>
                  </div>
                  <div className="text-2xl font-bold text-[var(--text-primary)]">{extras.expiringSoon.length}</div>
                  <div className="text-[11px] text-[var(--text-muted)] mt-1">
                    {extras.expiringSoon.length > 0
                      ? `next: ${new Date(extras.expiringSoon[0].expiresAt).toLocaleDateString()}`
                      : 'no upcoming expirations'}
                  </div>
                </div>
              </motion.div>
            )}

            {extras && extras.containerTopN.length > 0 && (
              <motion.div
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                className="mt-4 p-4 rounded-xl border border-[var(--border-primary)] bg-[var(--bg-secondary)]"
              >
                <div className="flex items-center gap-2 mb-3">
                  <Server size={14} className="text-[var(--color-accent)]" />
                  <span className="text-[10px] uppercase tracking-wider font-semibold text-[var(--text-muted)]">Container Resource Top 10</span>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="text-left text-[10px] uppercase tracking-wider text-[var(--text-muted)] border-b border-[var(--border-primary)]">
                        <th className="py-2 pr-4">Agent</th>
                        <th className="py-2 pr-4">Framework</th>
                        <th className="py-2 pr-4 text-right">CPU %</th>
                        <th className="py-2 pr-0 text-right">Memory</th>
                      </tr>
                    </thead>
                    <tbody>
                      {extras.containerTopN.map((c) => (
                        <tr key={c.agentId} className="border-b border-[var(--border-primary)]/40 hover:bg-[var(--bg-tertiary)]/50">
                          <td className="py-2 pr-4">
                            <Link href={`/admin/agent/${c.agentId}`} className="text-[var(--color-accent)] hover:underline">
                              {c.agentName}
                            </Link>
                          </td>
                          <td className="py-2 pr-4 text-[var(--text-muted)]">{c.framework}</td>
                          <td className="py-2 pr-4 text-right font-mono tabular-nums">{c.cpuPercent.toFixed(1)}%</td>
                          <td className="py-2 pr-0 text-right font-mono tabular-nums">
                            {c.memoryUsageMb.toFixed(0)} / {c.memoryLimitMb.toFixed(0)} MB
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </motion.div>
            )}

            {stats && (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4 gap-3">
                <StatCard label="Users" value={stats.totalUsers} icon={Users} iconColor="var(--color-accent)" />
                <StatCard label="Agents" value={stats.totalAgents} icon={Bot} iconColor="#60A5FA" />
                <StatCard label="Active" value={stats.activeAgents} icon={Activity} iconColor="#4ADE80" />
                <StatCard label="Revenue" value={`$${stats.totalRevenueUsd.toFixed(2)}`} icon={DollarSign} iconColor="#FBBF24" />
                <StatCard label="Messages" value={stats.totalMessages} icon={MessageSquare} iconColor="#60A5FA" />
                <StatCard label="Today" value={`+${stats.newUsersToday ?? 0}u / +${stats.newAgentsToday ?? 0}a`} icon={Sunrise} iconColor="#34D399" />
                <StatCard label="Rev 7d" value={`$${(stats.revenueWeek ?? 0).toFixed(2)}`} icon={TrendingUp} iconColor="#FBBF24" />
              </div>
            )}
          </>
        )}

        {/* ── Tab Switcher + Table Area ─────────────────────── */}
        <motion.div className="card glass-noise min-w-0 p-3 sm:p-5" variants={cardVariants}>
          {/* ── Overview Tab ─────────────────────────────────── */}
          {activeTab === 'overview' && stats && (
            <div className="space-y-5">
              {/* Framework + Tier Distribution */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                {/* Framework Distribution */}
                <div className="rounded-xl border border-[var(--border-default)] p-5 bg-[var(--bg-elevated)]">
                  <div className="flex items-center gap-2 mb-4">
                    <div className="w-8 h-8 rounded-lg bg-[var(--color-accent)]/12 flex items-center justify-center flex-shrink-0">
                      <BarChart3 size={16} className="text-[var(--color-accent)]" />
                    </div>
                    <div>
                      <h3 className="text-sm font-semibold text-[var(--text-primary)]">Framework Distribution</h3>
                      <p className="text-[10px] text-[var(--text-muted)]">{stats.totalAgents} total agents</p>
                    </div>
                  </div>
                  <div className="space-y-3">
                    {frameworkDistribution.map((fw) => (
                      <div key={fw.key}>
                        <div className="flex items-center justify-between mb-1.5">
                          <div className="flex items-center gap-2">
                            <span className="w-2.5 h-2.5 rounded-full flex-shrink-0" style={{ backgroundColor: fw.color }} />
                            <span className="text-xs font-medium text-[var(--text-primary)]">{fw.label}</span>
                          </div>
                          <div className="flex items-center gap-2">
                            <span className="text-xs font-mono text-[var(--text-secondary)]">{fw.count}</span>
                            <span className="text-[10px] text-[var(--text-muted)] w-8 text-right">{fw.percent}%</span>
                          </div>
                        </div>
                        <div className="w-full h-2 rounded-full bg-[rgba(46,43,74,0.4)] overflow-hidden">
                          <div className="h-full rounded-full transition-all duration-700 ease-out" style={{ width: `${fw.percent}%`, backgroundColor: fw.color, minWidth: fw.count > 0 ? '4px' : '0' }} />
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Tier Distribution */}
                <div className="rounded-xl border border-[var(--border-default)] p-5 bg-[var(--bg-elevated)]">
                  <div className="flex items-center gap-2 mb-4">
                    <div className="w-8 h-8 rounded-lg bg-[#FBBF24]/12 flex items-center justify-center flex-shrink-0">
                      <PieChart size={16} className="text-[#FBBF24]" />
                    </div>
                    <div>
                      <h3 className="text-sm font-semibold text-[var(--text-primary)]">Stored base tiers</h3>
                      <p className="text-[10px] text-[var(--text-muted)]">Store subscriptions appear in effective plans under Users.</p>
                    </div>
                  </div>
                  <div className="space-y-3">
                    {tierDistribution.map((tier) => (
                      <div key={tier.key}>
                        <div className="flex items-center justify-between mb-1.5">
                          <div className="flex items-center gap-2">
                            <span className="w-2.5 h-2.5 rounded-full flex-shrink-0" style={{ backgroundColor: tier.color }} />
                            <span className="text-xs font-medium text-[var(--text-primary)]">{tier.label}</span>
                          </div>
                          <div className="flex items-center gap-2">
                            <span className="text-xs font-mono text-[var(--text-secondary)]">{tier.count}</span>
                            <span className="text-[10px] text-[var(--text-muted)] w-8 text-right">{tier.percent}%</span>
                          </div>
                        </div>
                        <div className="w-full h-2 rounded-full bg-[rgba(46,43,74,0.4)] overflow-hidden">
                          <div className="h-full rounded-full transition-all duration-700 ease-out" style={{ width: `${tier.percent}%`, backgroundColor: tier.color, minWidth: tier.count > 0 ? '4px' : '0' }} />
                        </div>
                      </div>
                    ))}
                  </div>
                  {/* Stacked overview bar */}
                  <div className="mt-4 pt-3 border-t border-[var(--border-default)]">
                    <p className="text-[10px] text-[var(--text-muted)] mb-2 uppercase tracking-wider font-semibold">Overview</p>
                    <div className="w-full h-4 rounded-full bg-[rgba(46,43,74,0.4)] overflow-hidden flex">
                      {tierDistribution.map((tier) => (
                        tier.count > 0 && (
                          <div key={tier.key} className="h-full transition-all duration-700 ease-out first:rounded-l-full last:rounded-r-full" style={{ width: `${tier.percent}%`, backgroundColor: tier.color, minWidth: '4px' }} title={`${tier.label}: ${tier.count} (${tier.percent}%)`} />
                        )
                      ))}
                    </div>
                  </div>
                </div>
              </div>

              {/* Recent Activity */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                {/* Recent Agent Creates */}
                <div className="rounded-xl border border-[var(--border-default)] p-5 bg-[var(--bg-elevated)]">
                  <div className="flex items-center gap-2 mb-4">
                    <div className="w-8 h-8 rounded-lg bg-[#4ADE80]/12 flex items-center justify-center flex-shrink-0">
                      <TrendingUp size={16} className="text-[#4ADE80]" />
                    </div>
                    <div>
                      <h3 className="text-sm font-semibold text-[var(--text-primary)]">Recent Agents</h3>
                      <p className="text-[10px] text-[var(--text-muted)]">Last 10 created</p>
                    </div>
                  </div>
                  {recentAgents.length === 0 ? (
                    <p className="text-xs text-[var(--text-muted)] py-4 text-center">No agents yet.</p>
                  ) : (
                    <div className="space-y-0">
                      {recentAgents.map((agent, i) => (
                        <Link
                          key={agent.id}
                          href={`/admin/agent/${agent.id}`}
                          className={`flex items-center justify-between py-2.5 hover:bg-[var(--bg-hover)] -mx-2 px-2 rounded-lg transition-colors ${i < recentAgents.length - 1 ? 'border-b border-[var(--border-default)]' : ''}`}
                        >
                          <div className="flex items-center gap-3 min-w-0 flex-1">
                            <div className="w-7 h-7 rounded-lg bg-[var(--color-accent)]/10 flex items-center justify-center flex-shrink-0">
                              <Bot size={12} className="text-[var(--color-accent)]" />
                            </div>
                            <div className="min-w-0 flex-1">
                              <p className="text-xs font-medium text-[var(--text-primary)] truncate">{agent.name}</p>
                              <p className="text-[10px] text-[var(--text-muted)]">by {agent.ownerUsername || 'unknown'}</p>
                            </div>
                          </div>
                          <div className="flex items-center gap-2 flex-shrink-0 ml-2">
                            <StatusBadge status={agent.status} />
                            <FrameworkTag framework={agent.framework} />
                            <span className="text-[10px] text-[var(--text-muted)] w-16 text-right">{timeAgo(agent.createdAt)}</span>
                          </div>
                        </Link>
                      ))}
                    </div>
                  )}
                </div>

                {/* Recent User Signups */}
                <div className="rounded-xl border border-[var(--border-default)] p-5 bg-[var(--bg-elevated)]">
                  <div className="flex items-center gap-2 mb-4">
                    <div className="w-8 h-8 rounded-lg bg-[#A855F7]/12 flex items-center justify-center flex-shrink-0">
                      <UserPlus size={16} className="text-[#A855F7]" />
                    </div>
                    <div>
                      <h3 className="text-sm font-semibold text-[var(--text-primary)]">Recent Signups</h3>
                      <p className="text-[10px] text-[var(--text-muted)]">Last 10 users</p>
                    </div>
                  </div>
                  {recentUsers.length === 0 ? (
                    <p className="text-xs text-[var(--text-muted)] py-4 text-center">No users yet.</p>
                  ) : (
                    <div className="space-y-0">
                      {recentUsers.map((u, i) => (
                        <button
                          key={u.id}
                          onClick={() => loadUserDetail(u.id)}
                          className={`flex items-center justify-between py-2.5 w-full text-left hover:bg-[var(--bg-hover)] -mx-2 px-2 rounded-lg transition-colors ${i < recentUsers.length - 1 ? 'border-b border-[var(--border-default)]' : ''}`}
                        >
                          <div className="flex items-center gap-3 min-w-0 flex-1">
                            <div className="w-7 h-7 rounded-lg bg-[#A855F7]/10 flex items-center justify-center flex-shrink-0">
                              <Users size={12} className="text-[#A855F7]" />
                            </div>
                            <div className="min-w-0 flex-1">
                              <p className="text-xs font-medium text-[var(--text-primary)] truncate">{u.accountKind === 'ios_guest' ? 'iOS Guest' : u.username}</p>
                              <p className="text-[10px] text-[var(--text-muted)] truncate">{u.accountKind === 'ios_guest' ? u.id : u.email}</p>
                            </div>
                          </div>
                          <div className="flex items-center gap-2 flex-shrink-0 ml-2">
                            {u.guestState === 'linked' ? <span className="text-xs text-[var(--text-muted)]">Transferred</span> : <TierBadge tier={u.effectiveTier ?? u.tier} />}
                            <span className="text-[10px] text-[var(--text-muted)] w-16 text-right">{timeAgo(u.createdAt)}</span>
                          </div>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* ── Agents Tab ──────────────────────────────────── */}
          {activeTab === 'agents' && (
            <>
              <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 mb-5">
                <h2 className="text-lg font-semibold text-[var(--text-primary)]">
                  All Agents
                  <span className="text-sm font-normal ml-2 text-[var(--text-muted)]">
                    ({frameworkFilteredAgents.length}{agentsPagination.total > agents.length ? ` of ${agentsPagination.total}` : ''})
                  </span>
                </h2>

                <div className="flex flex-col gap-3 w-full">
                  <div className="flex flex-col sm:flex-row items-start sm:items-center gap-3">
                    {/* Status filters */}
                    <div className="flex w-full flex-wrap items-center gap-1 rounded-xl bg-[rgba(46,43,74,0.3)] p-1 sm:w-auto">
                      {STATUS_FILTERS.map((f) => (
                        <button
                          key={f.key}
                          onClick={() => setStatusFilter(f.key)}
                          className={`min-w-[74px] flex-1 rounded-lg px-3 py-1.5 text-xs font-medium transition-all duration-150 sm:flex-none ${
                            statusFilter === f.key
                              ? 'text-[var(--text-primary)] bg-[var(--color-accent)]/20'
                              : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                          }`}
                        >
                          {f.label}
                        </button>
                      ))}
                    </div>

                    {/* Framework filter */}
                    <div className="flex w-full flex-wrap items-center gap-1 rounded-xl bg-[rgba(46,43,74,0.3)] p-1 sm:w-auto">
                      {[{ key: 'all', label: 'All FW' }, ...Object.entries(FRAMEWORK_META).map(([k, v]) => ({ key: k, label: v.label }))].map((f) => (
                        <button
                          key={f.key}
                          onClick={() => setFrameworkFilter(f.key)}
                          className={`min-w-[82px] flex-1 rounded-lg px-3 py-1.5 text-xs font-medium transition-all duration-150 sm:flex-none ${
                            frameworkFilter === f.key
                              ? 'text-[var(--text-primary)] bg-[var(--color-accent)]/20'
                              : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                          }`}
                        >
                          {f.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Search */}
                  <div className="flex items-center gap-2 rounded-xl px-4 py-2.5 bg-[var(--bg-elevated)] border border-[var(--border-default)] transition-all duration-200 focus-within:border-[rgba(6,182,212,0.4)] max-w-md">
                    <Search size={16} className="text-[var(--text-muted)]" />
                    <input
                      type="text"
                      placeholder="Search agents, owners, IDs..."
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      className="bg-transparent outline-none text-sm w-full text-[var(--text-primary)] placeholder:text-[var(--text-muted)]"
                    />
                    {searchQuery && (
                      <button onClick={() => setSearchQuery('')} className="text-[var(--text-muted)] hover:text-[var(--text-primary)]">
                        <XCircle size={14} />
                      </button>
                    )}
                  </div>
                </div>
              </div>

              {/* Agents Table */}
              {frameworkFilteredAgents.length === 0 ? (
                <div className="flex flex-col items-center justify-center py-16">
                  <Bot size={40} className="text-[var(--text-muted)] mb-3 opacity-40" />
                  <p className="text-sm text-[var(--text-muted)]">
                    {agents.length === 0 ? 'No agents on the platform yet.' : 'No agents match your filters.'}
                  </p>
                </div>
              ) : (
                <>
                <div className="sm:hidden space-y-3">
                  {frameworkFilteredAgents.map((agent) => {
                    const inProgress = actionInProgress[agent.id];
                    return (
                      <article
                        key={agent.id}
                        className="rounded-xl border border-[var(--border-default)] bg-[var(--bg-elevated)] p-4"
                      >
                        <div className="flex items-start justify-between gap-3">
                          <Link href={`/admin/agent/${agent.id}`} className="min-w-0 flex-1 group">
                            <div className="flex items-center gap-2">
                              <div className="w-8 h-8 rounded-lg bg-[var(--color-accent)]/12 flex items-center justify-center flex-shrink-0">
                                <Bot size={14} className="text-[var(--color-accent)]" />
                              </div>
                              <div className="min-w-0">
                                <p className="text-sm font-semibold truncate text-[var(--text-primary)] group-hover:text-[var(--color-accent)]">
                                  {agent.name}
                                </p>
                                <p className="text-[10px] font-mono truncate text-[var(--text-muted)]">
                                  {agent.id.slice(0, 10)} · {timeAgo(agent.createdAt)}
                                </p>
                              </div>
                            </div>
                          </Link>
                          <StatusBadge status={agent.status} />
                        </div>

                        <div className="mt-3 grid grid-cols-2 gap-2 text-xs">
                          <div className="rounded-lg border border-[var(--border-default)] bg-[var(--bg-card)] p-2">
                            <p className="mb-1 text-[10px] uppercase tracking-wider text-[var(--text-muted)]">Owner</p>
                            <button
                              onClick={() => {
                                const ownerUser = users.find((u) => u.username === agent.ownerUsername);
                                if (ownerUser) loadUserDetail(ownerUser.id);
                              }}
                              className="max-w-full truncate text-left font-mono text-[var(--text-secondary)] hover:text-[var(--color-accent)]"
                            >
                              {agent.ownerUsername ?? shortenAddress(agent.ownerWallet ?? '', 4)}
                            </button>
                          </div>
                          <div className="rounded-lg border border-[var(--border-default)] bg-[var(--bg-card)] p-2">
                            <p className="mb-1 text-[10px] uppercase tracking-wider text-[var(--text-muted)]">Framework</p>
                            <FrameworkTag framework={agent.framework} />
                          </div>
                          <div className="rounded-lg border border-[var(--border-default)] bg-[var(--bg-card)] p-2">
                            <p className="mb-1 text-[10px] uppercase tracking-wider text-[var(--text-muted)]">Messages</p>
                            <p className="font-mono text-[var(--text-primary)]">{agent.messageCount?.toLocaleString() ?? 0}</p>
                          </div>
                          <div className="rounded-lg border border-[var(--border-default)] bg-[var(--bg-card)] p-2">
                            <p className="mb-1 text-[10px] uppercase tracking-wider text-[var(--text-muted)]">Created</p>
                            <p className="text-[var(--text-primary)]">{timeAgo(agent.createdAt)}</p>
                          </div>
                        </div>

                        <div className="mt-3 grid grid-cols-3 gap-2">
                          <Link
                            href={`/admin/agent/${agent.id}`}
                            className="flex items-center justify-center gap-1 rounded-lg border border-[var(--color-accent)]/20 bg-[var(--color-accent)]/10 px-3 py-2 text-xs font-semibold text-[var(--color-accent)]"
                          >
                            <ExternalLink size={11} />
                            View
                          </Link>
                          <button
                            onClick={() => handlePause(agent.id)}
                            disabled={
                              agent.status === 'paused' ||
                              agent.status === 'killed' ||
                              agent.status === 'sleeping' ||
                              agent.status === 'restarting' ||
                              !!inProgress
                            }
                            className="flex items-center justify-center gap-1 rounded-lg border border-amber-400/20 bg-amber-400/10 px-3 py-2 text-xs font-semibold text-amber-400 disabled:opacity-30"
                          >
                            {inProgress === 'pause' ? <RefreshCw size={11} className="animate-spin" /> : <Pause size={11} />}
                            Pause
                          </button>
                          <button
                            onClick={() => handleKill(agent.id)}
                            disabled={agent.status === 'killed' || !!inProgress}
                            className="flex items-center justify-center gap-1 rounded-lg border border-red-400/20 bg-red-400/10 px-3 py-2 text-xs font-semibold text-red-400 disabled:opacity-30"
                          >
                            {inProgress === 'kill' ? <RefreshCw size={11} className="animate-spin" /> : <XCircle size={11} />}
                            Kill
                          </button>
                        </div>
                      </article>
                    );
                  })}
                </div>

                <div className="hidden sm:block overflow-x-auto -mx-3 sm:-mx-0 px-3 sm:px-0">
                  <table className="w-full text-left text-xs sm:text-sm" style={{ tableLayout: 'auto', minWidth: '700px' }}>
                    <thead>
                      <tr className="border-b border-[var(--border-default)]">
                        {['Agent', 'Owner', 'Framework', 'Status', 'Messages', 'Created', 'Actions'].map(
                          (header) => (
                            <th
                              key={header}
                              className="pb-3 pr-4 text-[10px] sm:text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]"
                            >
                              {header}
                            </th>
                          )
                        )}
                      </tr>
                    </thead>
                    <tbody>
                      {frameworkFilteredAgents.map((agent) => {
                        const inProgress = actionInProgress[agent.id];
                        return (
                          <tr
                            key={agent.id}
                            className="transition-colors hover:bg-[var(--bg-card)] border-b border-[var(--border-default)]"
                          >
                            {/* Agent name — clickable */}
                            <td className="py-3.5 pr-4">
                              <Link href={`/admin/agent/${agent.id}`} className="flex items-center gap-3 group">
                                <div className="w-8 h-8 rounded-lg bg-[var(--color-accent)]/12 flex items-center justify-center flex-shrink-0">
                                  <Bot size={14} className="text-[var(--color-accent)]" />
                                </div>
                                <div className="min-w-0">
                                  <p className="text-sm font-medium truncate max-w-[180px] text-[var(--text-primary)] group-hover:text-[var(--color-accent)] transition-colors">
                                    {agent.name}
                                    <ExternalLink size={10} className="inline ml-1.5 opacity-0 group-hover:opacity-100 transition-opacity" />
                                  </p>
                                  <p className="text-xs font-mono truncate max-w-[180px] text-[var(--text-muted)]">
                                    {agent.id.slice(0, 8)}...
                                  </p>
                                </div>
                              </Link>
                            </td>

                            {/* Owner — clickable to open user detail */}
                            <td className="py-3.5 pr-4">
                              <button
                                onClick={() => {
                                  const ownerUser = users.find((u) => u.username === agent.ownerUsername);
                                  if (ownerUser) loadUserDetail(ownerUser.id);
                                }}
                                className="text-xs font-mono px-2 py-1 rounded-md bg-[var(--bg-elevated)] text-[var(--text-secondary)] hover:text-[var(--color-accent)] hover:bg-[var(--color-accent)]/10 transition-colors cursor-pointer"
                              >
                                {agent.ownerUsername ?? shortenAddress(agent.ownerWallet ?? '', 4)}
                              </button>
                            </td>

                            {/* Framework */}
                            <td className="py-3.5 pr-4">
                              <FrameworkTag framework={agent.framework} />
                            </td>

                            {/* Status */}
                            <td className="py-3.5 pr-4">
                              <StatusBadge status={agent.status} />
                            </td>

                            {/* Messages */}
                            <td className="py-3.5 pr-4">
                              <span className="text-xs font-mono text-[var(--text-secondary)]">
                                {agent.messageCount?.toLocaleString() ?? 0}
                              </span>
                            </td>

                            {/* Created */}
                            <td className="py-3.5 pr-4">
                              <span className="text-xs text-[var(--text-muted)]">
                                {timeAgo(agent.createdAt)}
                              </span>
                            </td>

                            {/* Actions */}
                            <td className="py-3.5">
                              <div className="flex items-center gap-1.5">
                                {/* View button */}
                                <Link
                                  href={`/admin/agent/${agent.id}`}
                                  className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium transition-all duration-200 bg-[var(--color-accent)]/10 text-[var(--color-accent)] border border-[var(--color-accent)]/20 hover:bg-[var(--color-accent)]/20"
                                  title="View agent dashboard"
                                >
                                  <ExternalLink size={11} />
                                </Link>

                                {/* Pause button */}
                                <button
                                  onClick={() => handlePause(agent.id)}
                                  disabled={
                                    agent.status === 'paused' ||
                                    agent.status === 'killed' ||
                                    agent.status === 'sleeping' ||
                                    agent.status === 'restarting' ||
                                    !!inProgress
                                  }
                                  className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium transition-all duration-200 disabled:opacity-30 disabled:cursor-not-allowed bg-amber-400/10 text-amber-400 border border-amber-400/20 hover:bg-amber-400/20"
                                  title="Pause agent"
                                >
                                  {inProgress === 'pause' ? (
                                    <RefreshCw size={11} className="animate-spin" />
                                  ) : (
                                    <Pause size={11} />
                                  )}
                                </button>

                                {/* Kill button */}
                                <button
                                  onClick={() => handleKill(agent.id)}
                                  disabled={agent.status === 'killed' || !!inProgress}
                                  className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium transition-all duration-200 disabled:opacity-30 disabled:cursor-not-allowed bg-red-400/10 text-red-400 border border-red-400/20 hover:bg-red-400/20"
                                  title="Kill agent"
                                >
                                  {inProgress === 'kill' ? (
                                    <RefreshCw size={11} className="animate-spin" />
                                  ) : (
                                    <XCircle size={11} />
                                  )}
                                </button>
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
                </>
              )}

              {/* Load More / Load All */}
              {agentsPagination.hasMore && (
                <div className="flex justify-center gap-3 mt-4">
                  <button
                    onClick={handleLoadMoreAgents}
                    disabled={loadingMoreAgents}
                    className="flex items-center gap-2 px-5 py-2.5 rounded-xl text-sm font-medium transition-all duration-200 bg-[var(--bg-elevated)] border border-[var(--border-default)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:border-[rgba(6,182,212,0.4)] disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    {loadingMoreAgents ? (
                      <RefreshCw size={14} className="animate-spin" />
                    ) : (
                      <Download size={14} />
                    )}
                    {loadingMoreAgents ? 'Loading…' : `Load more (+50)`}
                  </button>
                  <button
                    onClick={handleLoadAllAgents}
                    disabled={loadingMoreAgents}
                    className="flex items-center gap-2 px-5 py-2.5 rounded-xl text-sm font-medium transition-all duration-200 bg-[var(--color-accent)]/10 border border-[var(--color-accent)]/30 text-[var(--color-accent)] hover:bg-[var(--color-accent)]/20 disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    <Download size={14} />
                    Load all ({agentsPagination.total - agents.length} remaining)
                  </button>
                </div>
              )}
            </>
          )}

          {/* ── Users Tab ───────────────────────────────────── */}
          {activeTab === 'users' && (
            <>
              <CreditPricing />
              <div className="flex flex-col gap-3 mb-5">
                <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
                  <h2 className="text-lg font-semibold text-[var(--text-primary)]">
                    All Users
                    <span className="text-sm font-normal ml-2 text-[var(--text-muted)]">
                      ({filteredUsers.length}{filteredUsers.length !== users.length ? ` of ${users.length}` : ''})
                    </span>
                  </h2>

                  {/* Tier filter */}
                  <div className="flex items-center gap-1 p-1 rounded-xl bg-[rgba(46,43,74,0.3)] overflow-x-auto">
                    {[{ key: 'all', label: 'All' }, { key: 'free', label: 'Free' }, { key: 'starter', label: 'Starter' }, { key: 'founders_annual', label: 'Founders Annual' }, { key: 'founding_member', label: 'Founding Lifetime' }, { key: 'pro', label: 'Pro' }, { key: 'business', label: 'Business' }, { key: 'banned', label: 'Banned' }].map((f) => (
                      <button
                        key={f.key}
                        onClick={() => setUserTierFilter(f.key)}
                        className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-all duration-150 whitespace-nowrap ${
                          userTierFilter === f.key
                            ? 'text-[var(--text-primary)] bg-[var(--color-accent)]/20'
                            : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                        }`}
                      >
                        {f.label}
                      </button>
                    ))}
                  </div>
                </div>

                <label className="flex items-center gap-2 text-xs text-[var(--text-muted)]">
                  Account type
                  <select aria-label="Account type" value={accountKindFilter} onChange={event => setAccountKindFilter(event.target.value)} className="rounded-lg border border-[var(--border-default)] bg-[var(--bg-card)] px-3 py-2 text-[var(--text-primary)]">
                    <option value="all">All accounts</option><option value="registered">Registered users</option><option value="guest">iOS guests</option><option value="linked">Linked guests</option>
                  </select>
                </label>
                {/* Search */}
                <div className="flex items-center gap-2 rounded-xl px-4 py-2.5 bg-[var(--bg-elevated)] border border-[var(--border-default)] transition-all duration-200 focus-within:border-[rgba(6,182,212,0.4)] max-w-md">
                  <Search size={16} className="text-[var(--text-muted)]" />
                  <input
                    type="text"
                    placeholder="Search users by name, email, wallet, referrer..."
                    value={userSearchQuery}
                    onChange={(e) => setUserSearchQuery(e.target.value)}
                    className="bg-transparent outline-none text-sm w-full text-[var(--text-primary)] placeholder:text-[var(--text-muted)]"
                  />
                  {userSearchQuery && (
                    <button onClick={() => setUserSearchQuery('')} className="text-[var(--text-muted)] hover:text-[var(--text-primary)]">
                      <XCircle size={14} />
                    </button>
                  )}
                </div>
              </div>

              {filteredUsers.length === 0 ? (
                <div className="flex flex-col items-center justify-center py-16">
                  <Users size={40} className="text-[var(--text-muted)] mb-3 opacity-40" />
                  <p className="text-sm text-[var(--text-muted)]">
                    {users.length === 0 ? 'No users on the platform yet.' : 'No users match your filters.'}
                  </p>
                </div>
              ) : (
                <div className="overflow-x-auto -mx-3 sm:-mx-0 px-3 sm:px-0">
                  <table className="w-full text-left text-xs sm:text-sm" style={{ minWidth: '900px' }}>
                    <thead>
                      <tr className="border-b border-[var(--border-default)]">
                        {[
                          { key: 'user', label: 'User', sortable: false },
                          { key: 'referredBy', label: 'Referred by', sortable: false },
                          { key: 'referralGivenCount', label: 'Refs', sortable: true },
                          { key: 'tier', label: 'Effective plan', sortable: false },
                          { key: 'agentCount', label: 'Agents', sortable: true },
                          { key: 'paymentCount', label: 'Payments', sortable: true },
                          { key: 'aiCreditsBalance', label: 'AI Credits', sortable: true },
                          { key: 'createdAt', label: 'Joined', sortable: true },
                          { key: 'actions', label: '', sortable: false },
                        ].map((col) => (
                          <th
                            key={col.key}
                            className={`pb-3 pr-4 text-[10px] sm:text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)] ${col.sortable ? 'cursor-pointer select-none hover:text-[var(--text-primary)]' : ''}`}
                            onClick={() => {
                              if (!col.sortable) return;
                              const sortKey = col.key as typeof userSortBy;
                              if (userSortBy === sortKey) setUserSortDir((d) => d === 'asc' ? 'desc' : 'asc');
                              else { setUserSortBy(sortKey); setUserSortDir('desc'); }
                            }}
                          >
                            <span className="flex items-center gap-1">
                              {col.label}
                              {col.sortable && userSortBy === col.key && (
                                <span className="text-[var(--color-accent)]">{userSortDir === 'asc' ? ' ↑' : ' ↓'}</span>
                              )}
                            </span>
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {filteredUsers.map((u) => (
                        <tr
                          key={u.id}
                          onClick={() => loadUserDetail(u.id)}
                          className="transition-colors hover:bg-[var(--bg-hover)] border-b border-[var(--border-default)] cursor-pointer"
                        >
                          {/* User */}
                          <td className="py-3.5 pr-4">
                            <div className="flex items-center gap-3">
                              <div className="w-8 h-8 rounded-lg bg-[var(--color-accent)]/12 flex items-center justify-center flex-shrink-0">
                                <span className="text-xs font-bold text-[var(--color-accent)]">{u.username[0]?.toUpperCase()}</span>
                              </div>
                              <div>
                                <span className="text-xs font-medium text-[var(--text-primary)] block">{u.accountKind === 'ios_guest' ? 'iOS Guest' : u.username}</span>
                                <span className="text-[10px] text-[var(--text-muted)]">{u.accountKind === 'ios_guest' ? u.id : u.email}</span>
                              </div>
                              {u.isAdmin && (
                                <span className="text-[9px] font-bold px-1.5 py-0.5 rounded bg-cyan-500/15 text-cyan-400 uppercase">Admin</span>
                              )}
                              {u.accountKind === 'ios_guest' && <span className="text-[9px] font-bold px-1.5 py-0.5 rounded bg-[var(--bg-elevated)] text-[var(--text-muted)]">{u.guestState === 'linked' ? 'Linked guest' : 'Guest · no email'}</span>}
                              {u.accountKind !== 'ios_guest' && u.emailVerified === false && (
                                <span className="text-[9px] font-bold px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-400 uppercase">Email unverified</span>
                              )}
                            </div>
                          </td>

                          {/* Referred by */}
                          <td className="py-3.5 pr-4">
                            {u.referredBy ? (
                              <div className="min-w-0">
                                <div className="flex items-center gap-1.5">
                                  <span className="text-xs font-medium text-[var(--text-primary)] truncate max-w-[150px]">
                                    {u.referredBy.referrerUsername || u.referredBy.referrerEmail}
                                  </span>
                                  {u.referredBy.isFlagged && (
                                    <>
                                      <span title={u.referredBy.flagReason || 'Flagged'} className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-red-500/10 text-red-400 border border-red-500/20 text-[9px] font-bold uppercase">
                                        <AlertTriangle size={10} />
                                        Flagged
                                      </span>
                                      <button
                                        type="button"
                                        onClick={(event) => {
                                          event.stopPropagation();
                                          void handleUnflagReferral(u.referredBy!.referralId);
                                        }}
                                        disabled={!!actionInProgress[`referral:${u.referredBy.referralId}`]}
                                        className="px-1.5 py-0.5 rounded bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 text-[9px] font-bold uppercase hover:bg-emerald-500/20 disabled:opacity-50"
                                      >
                                        {actionInProgress[`referral:${u.referredBy.referralId}`] ? '...' : 'Unflag'}
                                      </button>
                                    </>
                                  )}
                                  {u.referredBy.rewardClaimed && !u.referredBy.isFlagged && (
                                    <span className="px-1.5 py-0.5 rounded bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 text-[9px] font-bold uppercase">
                                      Claimed
                                    </span>
                                  )}
                                </div>
                                <div className="text-[10px] text-[var(--text-muted)] truncate max-w-[220px]">
                                  {u.referredBy.referrerEmail}
                                  {u.referredBy.signupIp ? ` · ${u.referredBy.signupIp}` : ''}
                                </div>
                              </div>
                            ) : (
                              <span className="text-xs text-[var(--text-muted)]">—</span>
                            )}
                          </td>

                          {/* Referrals given */}
                          <td className="py-3.5 pr-4">
                            <span className={`text-sm font-mono ${(u.referralGivenCount ?? 0) >= 5 ? 'text-amber-400' : 'text-[var(--text-primary)]'}`}>
                              {(u.referralGivenCount ?? 0).toLocaleString()}
                            </span>
                          </td>

                          {/* Tier */}
                          <td className="py-3.5 pr-4">
                            {u.guestState === 'linked' ? <span className="text-xs text-[var(--text-muted)]">Transferred</span> : <TierBadge tier={u.effectiveTier ?? u.tier} />}
                            {u.applePlans?.map(p => <div key={p.productId + p.expiresAt} className="mt-1 text-[10px] text-[var(--text-muted)]">Apple confirmed · {p.environment}</div>)}
                            {u.guestState === 'linked' && <div className="mt-1 text-[10px] text-[var(--text-muted)]">Transferred to account</div>}
                          </td>

                          {/* Agent count */}
                          <td className="py-3.5 pr-4">
                            <span className="text-sm font-mono text-[var(--text-primary)]">
                              {u.agentCount}
                            </span>
                          </td>

                          {/* Payment count */}
                          <td className="py-3.5 pr-4">
                            <span className="text-sm font-mono text-[var(--text-primary)]">
                              {u.paymentCount}
                            </span>
                          </td>

                          {/* AI Credits */}
                          <td className="py-3.5 pr-4">
                            <span className="text-sm font-mono text-[var(--text-primary)]">
                              {u.aiCreditsBalance.toLocaleString()}
                            </span>
                          </td>

                          {/* Joined */}
                          <td className="py-3.5 pr-4">
                            <span className="text-xs text-[var(--text-muted)]">
                              {timeAgo(u.createdAt)}
                            </span>
                          </td>

                          {/* Actions */}
                          <td className="py-3.5" onClick={(e) => e.stopPropagation()}>
                            {!u.isAdmin && (
                              <button
                                onClick={() => handleBanUser(u.id)}
                                className={`flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium transition-all duration-200 ${
                                  u.tier === 'banned'
                                    ? 'bg-green-400/10 text-green-400 border border-green-400/20 hover:bg-green-400/20'
                                    : 'bg-red-400/10 text-red-400 border border-red-400/20 hover:bg-red-400/20'
                                }`}
                                title={u.tier === 'banned' ? 'Unban user' : 'Ban user'}
                              >
                                {u.tier === 'banned' ? <CheckCircle2 size={11} /> : <XCircle size={11} />}
                                <span className="hidden sm:inline">{u.tier === 'banned' ? 'Unban' : 'Ban'}</span>
                              </button>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </>
          )}

          {/* ── Tickets Tab ──────────────────────────────────── */}
          {activeTab === 'tickets' && (() => {
            const TICKET_FILTERS = ['all', 'open', 'in_progress', 'resolved'] as const;
            const filteredTickets = ticketFilter === 'all' ? tickets : tickets.filter(t => t.status === ticketFilter);
            const statusColors: Record<string, string> = {
              open: 'text-amber-400 bg-amber-500/10 border-amber-500/20',
              in_progress: 'text-blue-400 bg-blue-500/10 border-blue-500/20',
              resolved: 'text-green-400 bg-green-500/10 border-green-500/20',
            };
            const priorityColors: Record<string, string> = {
              urgent: 'text-red-400',
              high: 'text-amber-400',
              normal: 'text-[var(--text-secondary)]',
              low: 'text-[var(--text-muted)]',
            };
            return (
              <>
                <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 mb-5">
                  <h2 className="text-lg font-semibold text-[var(--text-primary)]">
                    Support Tickets
                    <span className="text-sm font-normal ml-2 text-[var(--text-muted)]">({filteredTickets.length})</span>
                  </h2>
                  <div className="flex items-center gap-1 p-1 rounded-xl bg-[rgba(46,43,74,0.3)] overflow-x-auto">
                    {TICKET_FILTERS.map((f) => (
                      <button
                        key={f}
                        onClick={() => setTicketFilter(f)}
                        className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-all duration-150 capitalize ${
                          ticketFilter === f
                            ? 'text-[var(--text-primary)] bg-[var(--color-accent)]/20'
                            : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                        }`}
                      >
                        {f === 'all' ? 'All' : f.replace('_', ' ')}
                      </button>
                    ))}
                  </div>
                </div>

                {filteredTickets.length === 0 ? (
                  <div className="flex flex-col items-center justify-center py-16">
                    <Ticket size={40} className="text-[var(--text-muted)] mb-3 opacity-40" />
                    <p className="text-sm text-[var(--text-muted)]">
                      {tickets.length === 0 ? 'No support tickets yet.' : 'No tickets match this filter.'}
                    </p>
                  </div>
                ) : (
                  <div className="overflow-x-auto -mx-3 sm:-mx-0 px-3 sm:px-0">
                    <table className="w-full text-left text-xs sm:text-sm" style={{ minWidth: '650px' }}>
                      <thead>
                        <tr className="border-b border-[var(--border-default)]">
                          {['Subject', 'User', 'Category', 'Priority', 'Status', 'Updated', ''].map((h) => (
                            <th key={h} className="pb-3 pr-4 text-[10px] sm:text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">{h}</th>
                          ))}
                        </tr>
                      </thead>
                      <tbody>
                        {filteredTickets.map((ticket) => (
                          <tr key={ticket.id} className="transition-colors hover:bg-[var(--bg-card)] border-b border-[var(--border-default)]">
                            <td className="py-3.5 pr-4">
                              <p className="text-sm font-medium text-[var(--text-primary)] truncate max-w-[250px]">{ticket.subject}</p>
                              <p className="text-[10px] text-[var(--text-muted)] mt-0.5">{ticket.messages.length} message{ticket.messages.length !== 1 ? 's' : ''}</p>
                            </td>
                            <td className="py-3.5 pr-4">
                              <span className="text-xs font-medium px-2 py-1 rounded-md bg-[var(--bg-elevated)] text-[var(--text-secondary)]">
                                {ticket.userUsername}
                              </span>
                            </td>
                            <td className="py-3.5 pr-4">
                              <span className="text-xs text-[var(--text-muted)] capitalize">{ticket.category.replace('_', ' ')}</span>
                            </td>
                            <td className="py-3.5 pr-4">
                              <span className={`text-xs font-medium capitalize ${priorityColors[ticket.priority] ?? ''}`}>{ticket.priority}</span>
                            </td>
                            <td className="py-3.5 pr-4">
                              <select
                                value={ticket.status}
                                onChange={(e) => handleUpdateTicketStatus(ticket.id, e.target.value)}
                                className={`text-[10px] font-semibold px-2 py-1 rounded-full border capitalize cursor-pointer appearance-none bg-transparent ${statusColors[ticket.status] ?? statusColors.open}`}
                              >
                                <option value="open">Open</option>
                                <option value="in_progress">In Progress</option>
                                <option value="resolved">Resolved</option>
                              </select>
                            </td>
                            <td className="py-3.5 pr-4">
                              <span className="text-xs text-[var(--text-muted)]">{timeAgo(ticket.updatedAt)}</span>
                            </td>
                            <td className="py-3.5">
                              <a
                                href={`/admin/tickets/${ticket.id}`}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-medium bg-[var(--color-accent)]/10 text-[var(--color-accent)] border border-[var(--color-accent)]/20 hover:bg-[var(--color-accent)]/20 transition-colors"
                              >
                                Open
                                <ExternalLink size={10} />
                              </a>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </>
            );
          })()}

          {/* ── Purchases Tab ────────────────────────────────── */}
          {activeTab === 'purchases' && (
            <div className="space-y-4">
              <div className="flex flex-wrap gap-2 mb-3">
                <label className="flex items-center gap-2 px-2 text-xs">
                  <input type="checkbox" checked={annualOnly} onChange={event => setAnnualOnly(event.target.checked)} />
                  Founders Annual only
                </label>
                {(['all', 'confirmed', 'failed', 'pending', 'refunded'] as const).map((s) => (
                  <button
                    key={s}
                    onClick={() => setPaymentStatusFilter(s)}
                    className={`px-3 py-1.5 rounded-full text-xs font-medium border transition-colors ${
                      paymentStatusFilter === s
                        ? 'bg-[var(--color-accent)]/15 border-[var(--color-accent)] text-[var(--color-accent)]'
                        : 'bg-transparent border-[var(--border-primary)] text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    {s === 'all' ? 'All' : s.charAt(0).toUpperCase() + s.slice(1)}
                  </button>
                ))}
              </div>
              {paymentsLoading && payments.length === 0 ? (
                <div className="space-y-2">
                  {[1, 2, 3, 4, 5].map((i) => (
                    <div key={i} className="h-14 rounded-xl shimmer" />
                  ))}
                </div>
              ) : payments.length === 0 ? (
                <div className="text-center py-14">
                  <DollarSign size={28} className="mx-auto text-[var(--text-muted)] mb-3" />
                  <p className="text-sm text-[var(--text-muted)]">No payments yet.</p>
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-xs">
                    <thead>
                      <tr className="text-left text-[10px] font-semibold uppercase tracking-wider text-[var(--text-muted)] border-b border-[var(--border-default)]">
                        <th className="py-2 pr-3">When</th>
                        <th className="py-2 pr-3" scope="col">User</th>
                        <th className="py-2 pr-3" scope="col">Agent</th>
                        <th className="py-2 pr-3">Feature</th>
                        <th className="py-2 pr-3 text-right">Amount</th>
                        <th className="py-2 pr-3 text-right">Paid</th>
                        <th className="py-2 pr-3">Reason</th>
                        <th className="py-2 pr-3">Status · Reference</th>
                      </tr>
                    </thead>
                    <tbody>
                      {payments.map((p) => (
                        <tr key={p.id} className="border-b border-[var(--border-default)]/40 hover:bg-white/[0.02] transition-colors">
                          <td className="py-3 pr-3 text-[var(--text-secondary)] tabular-nums whitespace-nowrap">
                            {new Date(p.createdAt).toLocaleString([], { month: 'short', day: '2-digit', hour: '2-digit', minute: '2-digit' })}
                          </td>
                          <td className="py-3 pr-3 min-w-[10rem] text-[var(--text-primary)]">
                            <button type="button" onClick={() => loadUserDetail(p.userId)} className="max-w-[18rem] break-words text-left underline underline-offset-2 hover:text-[var(--color-accent)]">
                              {p.userAccountKind === 'ios_guest' ? 'iOS Guest' : p.userUsername ? `@${p.userUsername}` : p.userEmail || p.userId || 'Unknown user'}
                            </button>
                            {p.userAccountKind === 'ios_guest' && <div className="mt-1 max-w-[18rem] break-all text-[10px] text-[var(--text-muted)]">{p.userId}</div>}
                          </td>
                          <td className="py-3 pr-3 min-w-[10rem] text-[var(--text-primary)]">
                            <div className="max-w-[18rem] break-words">
                              {p.agentName || (p.agentId ? `Agent ${p.agentId}` : 'Account-wide')}
                            </div>
                            {p.agentFramework && (
                              <div className="text-[10px] text-[var(--text-muted)]">{p.agentFramework}</div>
                            )}
                          </td>
                          <td className="py-3 pr-3 text-[var(--text-secondary)] truncate">{formatFeatureKey(p.featureKey)}</td>
                          <td className="py-3 pr-3 text-right tabular-nums text-[var(--text-primary)]">{paymentAmount(p)}</td>
                          <td className="py-3 pr-3 text-right tabular-nums text-[var(--text-muted)] whitespace-nowrap">
                            {p.paymentToken === 'app_store'
                              ? `App Store${p.paymentEnvironment ? ` · ${p.paymentEnvironment}` : ''}`
                              : p.paymentToken === 'google_play'
                              ? 'Google Play'
                              : p.paymentToken === 'sol' && p.tokenAmount != null
                              ? `${p.tokenAmount.toFixed(4)} SOL`
                              : p.paymentToken === 'solana-x402-usdc' ? 'Solana x402 · USDC'
                              : p.paymentToken === 'credits' ? 'Credits'
                              : p.paymentToken === 'usdc' && p.txSignature.startsWith('incentiv:') ? 'Incentiv · USDC'
                              : p.paymentToken === 'usdc' && p.tokenAmount != null
                                ? `${p.tokenAmount.toFixed(2)} USDC`
                                : p.paymentToken === 'hatch' && p.tokenAmount != null
                                  ? `${p.tokenAmount.toLocaleString(undefined, { maximumFractionDigits: 0 })} $HATCHER`
                                  : p.paymentToken === 'ansem' && p.tokenAmount != null
                                    ? `${p.tokenAmount.toLocaleString(undefined, { maximumFractionDigits: 0 })} $ANSEM`
                                  : p.paymentToken === 'cryptnow-usdc'
                                    ? `CryptoNow${p.tokenAmount != null ? ` · ${p.tokenAmount.toFixed(2)} USDC` : ' USDC'}`
                                  : p.paymentToken === 'cryptnow-sol'
                                    ? `CryptoNow${p.tokenAmount != null ? ` · $${p.tokenAmount.toFixed(2)}` : ' SOL'}`
                                  : p.paymentToken === 'stripe'
                                    ? 'Stripe'
                                    : p.hatchAmount
                                      ? `${p.hatchAmount.toLocaleString(undefined, { maximumFractionDigits: 0 })} $HATCHER`
                                      : '—'}
                          </td>
                          <td className="py-2 pr-4 text-xs text-[var(--text-muted)]">
                            {p.failureReason ?? (p.status === 'confirmed' ? '—' : '')}
                          </td>
                          <td className="py-3 pr-3">
                            <div className="flex items-center gap-2 min-w-0">
                              <span className={`inline-flex text-[10px] font-semibold px-1.5 py-0.5 rounded-full ${
                                p.status === 'confirmed' ? 'bg-emerald-500/10 text-emerald-400' :
                                p.status === 'pending' ? 'bg-amber-500/10 text-amber-400' :
                                'bg-red-500/10 text-red-400'
                              }`}>{p.status}</span>
                              <AdminPaymentReference payment={p} />
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}

          {/* ── Health Tab ──────────────────────────────────── */}
          {activeTab === 'health' && (() => {
            const statusDot = (status: string) => (
              <span className={`w-2.5 h-2.5 rounded-full inline-block ${status === 'healthy' || status === 'online' ? 'bg-green-400' : 'bg-red-400'}`} />
            );

            if (healthLoading && !health) {
              return (
                <div className="flex flex-col items-center justify-center py-16">
                  <RefreshCw size={24} className="text-[var(--text-muted)] animate-spin mb-3" />
                  <p className="text-sm text-[var(--text-muted)]">Loading health data...</p>
                </div>
              );
            }

            if (!health) {
              return (
                <div className="flex flex-col items-center justify-center py-16">
                  <HeartPulse size={40} className="text-[var(--text-muted)] mb-3 opacity-40" />
                  <p className="text-sm text-[var(--text-muted)]">No health data available.</p>
                </div>
              );
            }

            return (
              <div className="space-y-6">
                {/* Auto-refresh indicator */}
                <div className="flex items-center justify-between">
                  <h2 className="text-lg font-semibold text-[var(--text-primary)]">System Health</h2>
                  <span className="text-[10px] text-[var(--text-muted)] flex items-center gap-1.5">
                    <span className="w-1.5 h-1.5 rounded-full bg-green-400 animate-pulse" />
                    Auto-refreshing every 30s
                  </span>
                </div>

                {/* Service status cards */}
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                  {/* API */}
                  <div className="rounded-xl border border-[var(--border-default)] p-4 bg-[var(--bg-elevated)]">
                    <div className="flex items-center justify-between mb-3">
                      <div className="flex items-center gap-2">
                        <Server size={16} className="text-[var(--color-accent)]" />
                        <span className="text-sm font-semibold text-[var(--text-primary)]">API</span>
                      </div>
                      {statusDot(health.api.status)}
                    </div>
                    <div className="space-y-1.5">
                      <div className="flex justify-between text-xs">
                        <span className="text-[var(--text-muted)]">Uptime</span>
                        <span className="text-[var(--text-secondary)]">{Math.floor(health.api.uptime / 3600)}h {Math.floor((health.api.uptime % 3600) / 60)}m</span>
                      </div>
                      <div className="flex justify-between text-xs">
                        <span className="text-[var(--text-muted)]">Memory</span>
                        <span className="text-[var(--text-secondary)]">{health.api.memory.used}MB / {health.api.memory.total}MB</span>
                      </div>
                    </div>
                  </div>

                  {/* Database */}
                  <div className="rounded-xl border border-[var(--border-default)] p-4 bg-[var(--bg-elevated)]">
                    <div className="flex items-center justify-between mb-3">
                      <div className="flex items-center gap-2">
                        <Database size={16} className="text-[#60A5FA]" />
                        <span className="text-sm font-semibold text-[var(--text-primary)]">Database</span>
                      </div>
                      {statusDot(health.database.status)}
                    </div>
                    <div className="space-y-1.5">
                      <div className="flex justify-between text-xs">
                        <span className="text-[var(--text-muted)]">Connections</span>
                        <span className="text-[var(--text-secondary)]">{health.database.connectionCount}</span>
                      </div>
                    </div>
                  </div>

                  {/* Redis */}
                  <div className="rounded-xl border border-[var(--border-default)] p-4 bg-[var(--bg-elevated)]">
                    <div className="flex items-center justify-between mb-3">
                      <div className="flex items-center gap-2">
                        <Zap size={16} className="text-[#FBBF24]" />
                        <span className="text-sm font-semibold text-[var(--text-primary)]">Redis</span>
                      </div>
                      {statusDot(health.redis.status)}
                    </div>
                    <div className="space-y-1.5">
                      <div className="flex justify-between text-xs">
                        <span className="text-[var(--text-muted)]">Memory</span>
                        <span className="text-[var(--text-secondary)]">{health.redis.usedMemory}</span>
                      </div>
                      <div className="flex justify-between text-xs">
                        <span className="text-[var(--text-muted)]">Clients</span>
                        <span className="text-[var(--text-secondary)]">{health.redis.connectedClients}</span>
                      </div>
                    </div>
                  </div>

                  {/* Docker */}
                  <div className="rounded-xl border border-[var(--border-default)] p-4 bg-[var(--bg-elevated)]">
                    <div className="flex items-center justify-between mb-3">
                      <div className="flex items-center gap-2">
                        <Layers size={16} className="text-[#4ADE80]" />
                        <span className="text-sm font-semibold text-[var(--text-primary)]">Docker</span>
                      </div>
                      {statusDot(health.docker.status)}
                    </div>
                    <div className="space-y-1.5">
                      <div className="flex justify-between text-xs">
                        <span className="text-[var(--text-muted)]">Running</span>
                        <span className="text-[var(--text-secondary)]">{health.docker.containersRunning}</span>
                      </div>
                      <div className="flex justify-between text-xs">
                        <span className="text-[var(--text-muted)]">Total</span>
                        <span className="text-[var(--text-secondary)]">{health.docker.containersTotal}</span>
                      </div>
                    </div>
                  </div>
                </div>

                <MailAudit />
                <RuntimeReliabilityPanel
                  emailOutbox={health.emailOutbox}
                  externalServices={health.externalServices}
                  runtimeReleases={health.runtimeReleases}
                />

                {/* Disk usage bar */}
                <div className="rounded-xl border border-[var(--border-default)] p-4 bg-[var(--bg-elevated)]">
                  <div className="flex items-center justify-between mb-3">
                    <div className="flex items-center gap-2">
                      <HardDrive size={16} className="text-[var(--text-muted)]" />
                      <span className="text-sm font-semibold text-[var(--text-primary)]">Disk Usage</span>
                    </div>
                    <span className="text-xs text-[var(--text-secondary)]">{health.disk.used} / {health.disk.total}</span>
                  </div>
                  <div className="w-full h-3 rounded-full bg-[rgba(46,43,74,0.4)] overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all duration-500 ${
                        health.disk.percent > 90 ? 'bg-red-500' : health.disk.percent > 70 ? 'bg-amber-500' : 'bg-[var(--color-accent)]'
                      }`}
                      style={{ width: `${health.disk.percent}%` }}
                    />
                  </div>
                  <span className="text-[10px] text-[var(--text-muted)] mt-1.5 block">{health.disk.percent}% used</span>
                </div>

                {/* Memory bar */}
                <div className="rounded-xl border border-[var(--border-default)] p-4 bg-[var(--bg-elevated)]">
                  <div className="flex items-center justify-between mb-3">
                    <div className="flex items-center gap-2">
                      <Activity size={16} className="text-[var(--text-muted)]" />
                      <span className="text-sm font-semibold text-[var(--text-primary)]">API Memory</span>
                    </div>
                    <span className="text-xs text-[var(--text-secondary)]">{health.api.memory.used}MB / {health.api.memory.total}MB</span>
                  </div>
                  <div className="w-full h-3 rounded-full bg-[rgba(46,43,74,0.4)] overflow-hidden">
                    <div
                      className="h-full rounded-full bg-[#60A5FA] transition-all duration-500"
                      style={{ width: `${health.api.memory.total ? Math.round((health.api.memory.used / health.api.memory.total) * 100) : 0}%` }}
                    />
                  </div>
                  <span className="text-[10px] text-[var(--text-muted)] mt-1.5 block">
                    {health.api.memory.total ? Math.round((health.api.memory.used / health.api.memory.total) * 100) : 0}% used
                  </span>
                </div>

                {/* CPU Load */}
                {health.cpu && (
                <div className="rounded-xl border border-[var(--border-default)] p-4 bg-[var(--bg-elevated)]">
                  <div className="flex items-center justify-between mb-3">
                    <div className="flex items-center gap-2">
                      <Activity size={16} className="text-[var(--text-muted)]" />
                      <span className="text-sm font-semibold text-[var(--text-primary)]">CPU Load</span>
                    </div>
                    <span className="text-xs text-[var(--text-secondary)]">{health.cpu.load1m} / {health.cpu.cores} cores</span>
                  </div>
                  <div className="w-full h-3 rounded-full bg-[rgba(46,43,74,0.4)] overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all duration-500 ${
                        health.cpu.percent > 90 ? 'bg-red-500' : health.cpu.percent > 70 ? 'bg-amber-500' : 'bg-[#F59E0B]'
                      }`}
                      style={{ width: `${Math.min(health.cpu.percent, 100)}%` }}
                    />
                  </div>
                  <span className="text-[10px] text-[var(--text-muted)] mt-1.5 block">{health.cpu.percent}% — load avg: {health.cpu.load1m} / {health.cpu.load5m} / {health.cpu.load15m}</span>
                </div>
                )}

                {/* System RAM */}
                {health.ram && (
                <div className="rounded-xl border border-[var(--border-default)] p-4 bg-[var(--bg-elevated)]">
                  <div className="flex items-center justify-between mb-3">
                    <div className="flex items-center gap-2">
                      <Activity size={16} className="text-[var(--text-muted)]" />
                      <span className="text-sm font-semibold text-[var(--text-primary)]">System RAM</span>
                    </div>
                    <span className="text-xs text-[var(--text-secondary)]">{health.ram.used} / {health.ram.total}</span>
                  </div>
                  <div className="w-full h-3 rounded-full bg-[rgba(46,43,74,0.4)] overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all duration-500 ${
                        health.ram.percent > 90 ? 'bg-red-500' : health.ram.percent > 70 ? 'bg-amber-500' : 'bg-[#A78BFA]'
                      }`}
                      style={{ width: `${health.ram.percent}%` }}
                    />
                  </div>
                  <span className="text-[10px] text-[var(--text-muted)] mt-1.5 block">{health.ram.percent}% used — {health.ram.available} available</span>
                </div>
                )}

                {/* PM2 Process List */}
                <div className="rounded-xl border border-[var(--border-default)] p-4 bg-[var(--bg-elevated)]">
                  <h3 className="text-sm font-semibold text-[var(--text-primary)] mb-3 flex items-center gap-2">
                    <Server size={16} className="text-[var(--text-muted)]" />
                    PM2 Processes
                  </h3>
                  {health.services.length === 0 ? (
                    <p className="text-xs text-[var(--text-muted)]">No PM2 processes found.</p>
                  ) : (
                    <div className="overflow-x-auto">
                      <table className="w-full text-left">
                        <thead>
                          <tr className="border-b border-[var(--border-default)]">
                            {['Process', 'Status', 'Uptime', 'Restarts'].map(h => (
                              <th key={h} className="pb-2 pr-4 text-[10px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">{h}</th>
                            ))}
                          </tr>
                        </thead>
                        <tbody>
                          {health.services.map((svc) => (
                            <tr key={svc.name} className="border-b border-[var(--border-default)] last:border-b-0">
                              <td className="py-2.5 pr-4">
                                <span className="text-xs font-medium text-[var(--text-primary)]">{svc.name}</span>
                              </td>
                              <td className="py-2.5 pr-4">
                                <span className="flex items-center gap-1.5">
                                  {statusDot(svc.status)}
                                  <span className={`text-xs font-medium capitalize ${svc.status === 'online' ? 'text-green-400' : 'text-red-400'}`}>{svc.status}</span>
                                </span>
                              </td>
                              <td className="py-2.5 pr-4">
                                <span className="text-xs text-[var(--text-secondary)]">{svc.uptime}</span>
                              </td>
                              <td className="py-2.5 pr-4">
                                <span className={`text-xs font-mono ${svc.restarts > 0 ? 'text-amber-400' : 'text-[var(--text-muted)]'}`}>{svc.restarts}</span>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              </div>
            );
          })()}

          {activeTab === 'analytics' && <AnalyticsTab />}

          {activeTab === 'egress' && <EgressTab />}


          {activeTab === 'audit' && <AuditLogTab />}

        </motion.div>

        {/* ── Error display ─────────────────────────────────── */}
        {error && (
          <motion.div
            className="card glass-noise p-5 border-l-4 border-red-500"
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
          >
            <div className="flex items-center gap-3">
              <AlertTriangle size={18} className="text-red-400" />
              <p className="text-sm text-red-400">
                {error}
              </p>
            </div>
          </motion.div>
        )}
      </div>

      {/* User Detail Slide-over */}
      {selectedUserId && (
        <div className="fixed inset-0 z-50 flex justify-end">
          {/* Backdrop */}
          <div className="absolute inset-0 bg-black/50" onClick={() => { setSelectedUserId(null); setUserDetail(null); }} />
          {/* Panel */}
          <div className="relative w-full max-w-full sm:max-w-lg bg-[var(--bg-elevated)] border-l border-[var(--border-default)] h-full overflow-y-auto shadow-2xl">
            <div className="p-4 sm:p-6">
              {/* Header */}
              <div className="flex items-center justify-between mb-6">
                <h2 className="text-lg font-bold text-[var(--text-primary)]">User Details</h2>
                <button onClick={() => { setSelectedUserId(null); setUserDetail(null); }} className="p-1.5 rounded-lg hover:bg-[var(--bg-hover)] text-[var(--text-muted)]">
                  ✕
                </button>
              </div>

              {userDetailLoading && <div className="text-center py-12 text-[var(--text-muted)] text-sm">Loading...</div>}

              {!userDetailLoading && userDetail && (
                <div className="space-y-6">
                  {/* Identity */}
                  <div>
                    <div className="flex items-center gap-3 mb-3">
                      <div className="w-10 h-10 rounded-full bg-[var(--color-accent)]/20 flex items-center justify-center text-sm font-bold text-[var(--color-accent)]">
                        {userDetail.username[0]?.toUpperCase()}
                      </div>
                      <div className="min-w-0">
                        <div className="font-semibold text-[var(--text-primary)]">{userDetail.accountKind === 'ios_guest' ? 'iOS Guest' : userDetail.username}</div>
                        <div className="text-xs text-[var(--text-muted)] break-all">{userDetail.accountKind === 'ios_guest' ? userDetail.id : userDetail.email}</div>
                      </div>
                      <div className="ml-auto flex items-center gap-1.5">
                        <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-semibold border ${userDetail.emailVerified ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20' : 'bg-amber-500/10 text-amber-400 border-amber-500/20'}`}>
                          {userDetail.accountKind === 'ios_guest' ? (userDetail.guestState === 'linked' ? 'Linked guest' : 'Guest · no email') : userDetail.emailVerified ? '✓ Email verified' : '⚠ Email unverified'}
                        </span>
                      </div>
                    </div>
                    {/* Ban/Unban action */}
                    {!userDetail.isAdmin && userDetail.guestState !== 'linked' && (
                      <div className="mt-3">
                        <button
                          onClick={() => handleBanUser(userDetail.id)}
                          className={`w-full flex items-center justify-center gap-2 px-4 py-2 rounded-lg text-xs font-medium transition-all duration-200 ${
                            userDetail.tier === 'banned'
                              ? 'bg-green-400/10 text-green-400 border border-green-400/20 hover:bg-green-400/20'
                              : 'bg-red-400/10 text-red-400 border border-red-400/20 hover:bg-red-400/20'
                          }`}
                        >
                          {userDetail.tier === 'banned' ? <CheckCircle2 size={14} /> : <XCircle size={14} />}
                          {userDetail.tier === 'banned' ? 'Unban User' : 'Ban User'}
                        </button>
                      </div>
                    )}

                    <div className="grid grid-cols-2 gap-2 text-xs mt-3">
                      <div className="p-2.5 rounded-lg bg-[var(--bg-card)] border border-[var(--border-default)]">
                        <div className="text-[var(--text-muted)] mb-0.5">Effective plan</div>
                        <div className="font-semibold text-[var(--text-primary)]">{userDetail.guestState === 'linked' ? 'Transferred' : <TierBadge tier={userDetail.effectiveTier ?? userDetail.tier} />}</div>
                      </div>
                      <div className="p-2.5 rounded-lg bg-[var(--bg-card)] border border-[var(--border-default)]">
                        <div className="text-[var(--text-muted)] mb-0.5">AI Credits</div>
                        <div className="font-semibold text-[var(--text-primary)]">{userDetail.aiCreditsBalance.toLocaleString()}</div>
                      </div>
                      <div className="p-2.5 rounded-lg bg-[var(--bg-card)] border border-[var(--border-default)]">
                        <div className="text-[var(--text-muted)] mb-0.5">Joined</div>
                        <div className="font-semibold text-[var(--text-primary)]">{new Date(userDetail.createdAt).toLocaleDateString()}</div>
                      </div>
                      <div className="p-2.5 rounded-lg bg-[var(--bg-card)] border border-[var(--border-default)]">
                        <div className="text-[var(--text-muted)] mb-0.5">Wallet</div>
                        <div className="font-semibold text-[var(--text-primary)] truncate">{userDetail.walletAddress ? `${userDetail.walletAddress.slice(0,6)}…${userDetail.walletAddress.slice(-4)}` : '—'}</div>
                      </div>
                    </div>
                  </div>

                  <AccountBillingState account={userDetail} onOpenAccount={loadUserDetail} />

                  {/* Referral Activity */}
                  <div>
                    <div className="flex items-center justify-between mb-2">
                      <h3 className="text-xs font-semibold text-[var(--text-muted)] uppercase tracking-wider">Referral Activity</h3>
                      <span className="text-[10px] text-[var(--text-muted)]">
                        {userDetail.referralsGiven.length} given · {userDetail.referralCreditGrants.length} grants
                      </span>
                    </div>

                    <div className="space-y-2">
                      <div className="p-2.5 rounded-lg bg-[var(--bg-card)] border border-[var(--border-default)] text-xs">
                        <div className="flex items-center justify-between gap-2 mb-1">
                          <span className="font-medium text-[var(--text-primary)]">Referred by</span>
                          {userDetail.referralReceived?.isFlagged && (
                            <div className="flex items-center gap-1.5">
                              <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-red-500/10 text-red-400 border border-red-500/20 text-[10px] font-semibold">
                                <AlertTriangle size={10} />
                                {userDetail.referralReceived.flagReason || 'flagged'}
                              </span>
                              <button
                                type="button"
                                onClick={() => handleApproveReferral(userDetail.referralReceived!.id)}
                                disabled={!!actionInProgress[`referral:${userDetail.referralReceived.id}`]}
                                className="px-2 py-0.5 rounded bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 text-[10px] font-semibold hover:bg-emerald-500/20 disabled:opacity-50"
                              >
                                {actionInProgress[`referral:${userDetail.referralReceived.id}`] ? 'Approving...' : 'Approve'}
                              </button>
                            </div>
                          )}
                          {userDetail.referralReceived?.rewardClaimed && !userDetail.referralReceived.isFlagged && (
                            <span className="px-1.5 py-0.5 rounded bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 text-[10px] font-semibold">
                              claimed
                            </span>
                          )}
                        </div>
                        {userDetail.referralReceived ? (
                          <div className="space-y-1 text-[var(--text-muted)]">
                            <div>
                              <span className="text-[var(--text-primary)]">
                                {userDetail.referralReceived.referrer.username || userDetail.referralReceived.referrer.email}
                              </span>
                              <span> · {userDetail.referralReceived.referrer.email}</span>
                            </div>
                            <div>
                              {`User code ${userDetail.referralReceived.referrer.referralCode || 'unknown'}`}
                              {userDetail.referralReceived.signupIp ? ` · IP ${userDetail.referralReceived.signupIp}` : ''}
                            </div>
                            <div>{new Date(userDetail.referralReceived.createdAt).toLocaleString()}</div>
                          </div>
                        ) : (
                          <p className="text-[var(--text-muted)]">No referral attribution.</p>
                        )}
                      </div>

                      <div>
                        <div className="text-[10px] uppercase tracking-wider text-[var(--text-muted)] mb-1.5">Referrals given</div>
                        {userDetail.referralsGiven.length === 0 ? (
                          <p className="text-xs text-[var(--text-muted)]">No referred users.</p>
                        ) : (
                          <div className="space-y-1.5">
                            {userDetail.referralsGiven.slice(0, 8).map(r => (
                              <div key={r.id} className="p-2.5 rounded-lg bg-[var(--bg-card)] border border-[var(--border-default)] text-xs">
                                <div className="flex items-start justify-between gap-2">
                                  <div className="min-w-0">
                                    <div className="font-medium text-[var(--text-primary)] truncate">
                                      {r.referred.username || r.referred.email}
                                    </div>
                                    <div className="text-[var(--text-muted)] truncate">
                                      {r.referred.email} · {formatFeatureKey(r.referred.tier)} · {r.referred.emailVerified ? 'verified' : 'unverified'}
                                    </div>
                                    <div className="text-[10px] text-[var(--text-muted)]">
                                      {timeAgo(r.createdAt)}{r.signupIp ? ` · ${r.signupIp}` : ''}
                                    </div>
                                  </div>
                                  <div className="flex flex-col items-end gap-1 shrink-0">
                                    <span className={`px-1.5 py-0.5 rounded text-[10px] font-semibold border ${r.isFlagged ? 'bg-red-500/10 text-red-400 border-red-500/20' : r.rewardClaimed ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20' : 'bg-amber-500/10 text-amber-400 border-amber-500/20'}`}>
                                      {r.isFlagged ? 'flagged' : r.rewardClaimed ? 'claimed' : 'pending'}
                                    </span>
                                    {r.isFlagged && (
                                      <button
                                        type="button"
                                        onClick={() => handleApproveReferral(r.id)}
                                        disabled={!!actionInProgress[`referral:${r.id}`]}
                                        className="px-1.5 py-0.5 rounded bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 text-[10px] font-semibold hover:bg-emerald-500/20 disabled:opacity-50"
                                      >
                                        {actionInProgress[`referral:${r.id}`] ? '...' : 'Approve'}
                                      </button>
                                    )}
                                    <span className="text-[10px] text-[var(--text-muted)]">{r.referred.aiCreditsBalance.toLocaleString()} credits</span>
                                  </div>
                                </div>
                                {r.flagReason && (
                                  <div className="mt-1.5 text-[10px] text-red-300 bg-red-500/10 rounded px-2 py-1 break-words">
                                    {r.flagReason}
                                  </div>
                                )}
                              </div>
                            ))}
                            {userDetail.referralsGiven.length > 8 && (
                              <div className="text-[10px] text-[var(--text-muted)] text-center">
                                Showing latest 8 of {userDetail.referralsGiven.length}
                              </div>
                            )}
                          </div>
                        )}
                      </div>

                      <div>
                        <div className="text-[10px] uppercase tracking-wider text-[var(--text-muted)] mb-1.5">Referral AI Credit grants</div>
                        {userDetail.referralCreditGrants.length === 0 ? (
                          <p className="text-xs text-[var(--text-muted)]">No referral grants recorded.</p>
                        ) : (
                          <div className="space-y-1.5">
                            {userDetail.referralCreditGrants.slice(0, 6).map(g => (
                              <div key={g.id} className="flex items-center justify-between gap-3 p-2.5 rounded-lg bg-[var(--bg-card)] border border-[var(--border-default)] text-xs">
                                <div className="min-w-0">
                                  <div className="font-medium text-[var(--text-primary)] truncate">{g.description || g.source}</div>
                                  <div className="text-[10px] text-[var(--text-muted)]">{new Date(g.createdAt).toLocaleString()}</div>
                                </div>
                                <div className="text-right shrink-0">
                                  <div className="font-mono text-[var(--text-primary)]">+{g.creditsGranted.toLocaleString()}</div>
                                  <div className="text-[10px] text-[var(--text-muted)]">{g.creditsRemaining.toLocaleString()} left</div>
                                </div>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Agents */}
                  <div>
                    <h3 className="text-xs font-semibold text-[var(--text-muted)] uppercase tracking-wider mb-2">Agents ({userDetail.agents.length})</h3>
                    {userDetail.agents.length === 0 ? (
                      <p className="text-xs text-[var(--text-muted)]">No agents yet.</p>
                    ) : (
                      <div className="space-y-1.5">
                        {userDetail.agents.map(a => (
                          <Link
                            key={a.id}
                            href={`/admin/agent/${a.id}`}
                            className="flex items-center justify-between p-2.5 rounded-lg bg-[var(--bg-card)] border border-[var(--border-default)] text-xs hover:border-[var(--color-accent)]/40 hover:bg-[var(--color-accent)]/5 transition-colors group"
                          >
                            <div className="flex items-center gap-2">
                              <span className="font-medium text-[var(--text-primary)] group-hover:text-[var(--color-accent)] transition-colors">{a.name}</span>
                              <FrameworkTag framework={a.framework} />
                              <ExternalLink size={10} className="text-[var(--text-muted)] opacity-0 group-hover:opacity-100 transition-opacity" />
                            </div>
                            <StatusBadge status={a.status} />
                          </Link>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Purchases / Features */}
                  <div>
                    <h3 className="text-xs font-semibold text-[var(--text-muted)] uppercase tracking-wider mb-2">Purchases ({userDetail.payments.length})</h3>
                    {userDetail.payments.length === 0 ? (
                      <p className="text-xs text-[var(--text-muted)]">No purchases yet.</p>
                    ) : (
                      <div className="space-y-1.5">
                        {userDetail.payments.map(p => (
                          <div key={p.id} className="p-2.5 rounded-lg bg-[var(--bg-card)] border border-[var(--border-default)] text-xs">
                            <div className="flex items-center justify-between mb-0.5">
                              <span className="font-medium text-[var(--text-primary)]">{formatFeatureKey(p.featureKey)}</span>
                              <span className={`px-1.5 py-0.5 rounded text-[10px] font-medium ${p.status === 'confirmed' ? 'bg-emerald-500/10 text-emerald-400' : p.status === 'pending' ? 'bg-amber-500/10 text-amber-400' : 'bg-red-500/10 text-red-400'}`}>{p.status}</span>
                            </div>
                            <div className="text-[var(--text-muted)]">{paymentAmount(p)} · {new Date(p.createdAt).toLocaleDateString()}</div>
                            <AdminPaymentReference payment={p} />
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Active Features */}
                  <div>
                    <h3 className="text-xs font-semibold text-[var(--text-muted)] uppercase tracking-wider mb-2">Active Features ({userDetail.features.filter(f => !f.expiresAt || new Date(f.expiresAt) > new Date()).length})</h3>
                    {userDetail.features.length === 0 ? (
                      <p className="text-xs text-[var(--text-muted)]">No active features.</p>
                    ) : (
                      <div className="space-y-1.5">
                        {userDetail.features.map(f => (
                          <div key={f.id} className="flex items-center justify-between p-2.5 rounded-lg bg-[var(--bg-card)] border border-[var(--border-default)] text-xs">
                            <span className="font-medium text-[var(--text-primary)]">{formatFeatureKey(f.featureKey)}</span>
                            <span className="text-[var(--text-muted)]">{f.expiresAt ? `until ${new Date(f.expiresAt).toLocaleDateString()}` : 'lifetime'}</span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </motion.div>
  );
}
