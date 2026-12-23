'use client';

import type { AlertPreferences } from '@/lib/api/methods';
import { KeyAccess, keyAccessLabel } from '@/components/KeyAccess';
import { WorkspacePortal } from '@/components/workspace/WorkspacePortal';
import { useWorkspace } from '@/components/workspace/WorkspaceContext';

import { useState, useEffect, useRef } from 'react';
import NextLink from 'next/link';
import { useTranslations } from 'next-intl';
import { useRouter } from '@/i18n/routing';
import { useAuth } from '@/lib/auth-context';
import { api, clearToken } from '@/lib/api';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { WalletEmailForm } from '@/components/auth/WalletEmailForm';
import { IncentivSignIn } from '@/components/auth/IncentivSignIn';
import { GoogleSignIn } from '@/components/auth/GoogleSignIn';
import { motion, AnimatePresence } from 'framer-motion';
import { useToast } from '@/components/ui/ToastProvider';
import { Link } from '@/i18n/routing';
import { REFERRAL_REWARD_AI_CREDITS } from '@/lib/referral-rewards';
import {
  ANALYTICS_CONSENT_EVENT,
  hasAnalyticsConsent,
  isDoNotTrackEnabled,
  persistAnalyticsConsent,
} from '@/lib/analytics-consent';
import Image from 'next/image';
import {
  User,
  Shield,
  ShieldCheck,
  Bell,
  CreditCard,
  AlertTriangle,
  Copy,
  Check,
  Eye,
  EyeOff,
  Key,
  RefreshCw,
  Trash2,
  Loader2,
  Gift,
  Users,
  Lock,
  Save,
  ArrowRight,
  Download,
  Wallet,
} from 'lucide-react';

// ── Animation variants ──────────────────────────────────────
const pageVariants = {
  hidden: { opacity: 0 },
  visible: { opacity: 1, transition: { duration: 0.35 } },
};

const tabContentVariants = {
  hidden: { opacity: 0, y: 8 },
  visible: { opacity: 1, y: 0, transition: { duration: 0.3, ease: [0.25, 0.46, 0.45, 0.94] as const } },
};

const displayFont = { fontFamily: 'var(--font-display), system-ui, sans-serif' };

function isStrongPassword(pw: string): boolean {
  return (
    pw.length >= 8 &&
    /[a-z]/.test(pw) &&
    /[A-Z]/.test(pw) &&
    /[0-9]/.test(pw) &&
    /[^A-Za-z0-9\s]/.test(pw)
  );
}

// ── Tier badge ──────────────────────────────────────────────
function TierBadge({ tier }: { tier: string }) {
  const styles: Record<string, string> = {
    free: 'bg-[var(--bg-card)] text-[var(--text-muted)] border-[var(--border-default)]',
    starter: 'bg-[var(--color-info-bg)] text-[var(--color-info)] border-[var(--color-info-border)]',
    basic: 'bg-[var(--color-accent-bg)] text-[var(--color-accent)] border-[var(--color-accent-border)]', // legacy alias
    pro: 'bg-[var(--color-accent-bg)] text-[var(--color-accent)] border-[var(--color-accent-border)]',
    business: 'bg-[var(--color-success-bg)] text-[var(--color-success)] border-[var(--color-success-border)]',
    founding_member: 'bg-[var(--color-accent)]/15 text-[var(--color-accent)] border-[var(--color-accent)]/30',
  };
  const labels: Record<string, string> = { founding_member: 'Founding', founders_annual: 'Founders Annual' };
  return (
    <span className={`text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-md border ${styles[tier] ?? styles.free}`}>
      {labels[tier] ?? tier}
    </span>
  );
}

// ── Avatar initials ─────────────────────────────────────────
function getAvatarColor(name: string) {
  const colors = ['var(--color-accent)', 'var(--color-info)', 'var(--color-success)', 'var(--color-warning)', 'var(--text-muted)'];
  let hash = 0;
  for (let i = 0; i < name.length; i++) hash = name.charCodeAt(i) + ((hash << 5) - hash);
  return colors[Math.abs(hash) % colors.length];
}

// ── Toggle Switch ───────────────────────────────────────────
function Toggle({
  checked,
  onChange,
  label,
  disabled = false,
}: {
  checked: boolean;
  onChange: (v: boolean) => void;
  label: string;
  disabled?: boolean;
}) {
  return (
    <button
      onClick={() => onChange(!checked)}
      disabled={disabled}
      className={`relative w-11 h-6 rounded-full transition-all duration-300 disabled:cursor-not-allowed disabled:opacity-50 ${disabled ? '' : 'cursor-pointer'} ${checked ? 'bg-[var(--color-accent)]' : 'bg-[var(--bg-hover)]'}`}
      role="switch"
      aria-checked={checked}
      aria-label={label}
    >
      <motion.span
        className="absolute top-0.5 left-0.5 w-5 h-5 rounded-full bg-white shadow-sm"
        animate={{ x: checked ? 20 : 0 }}
        transition={{ type: 'spring', stiffness: 500, damping: 30 }}
      />
    </button>
  );
}

// ── Input field ─────────────────────────────────────────────
function Field({
  label, value, onChange, type = 'text', placeholder, hint, disabled,
}: {
  label: string; value: string; onChange: (v: string) => void;
  type?: string; placeholder?: string; hint?: string; disabled?: boolean;
}) {
  const [show, setShow] = useState(false);
  const inputType = type === 'password' ? (show ? 'text' : 'password') : type;
  return (
    <div>
      <label className="block text-xs font-medium text-[var(--text-muted)] mb-1.5">{label}</label>
      <div className="relative">
        <input
          type={inputType}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder={placeholder}
          disabled={disabled}
          className="input w-full h-10 px-3 text-sm disabled:opacity-50 disabled:cursor-not-allowed"
        />
        {type === 'password' && (
          <button
            type="button"
            onClick={() => setShow((s) => !s)}
            className="absolute right-3 top-1/2 -translate-y-1/2 text-[var(--text-muted)] hover:text-[var(--text-secondary)] transition-colors cursor-pointer"
          >
            {show ? <EyeOff size={14} /> : <Eye size={14} />}
          </button>
        )}
      </div>
      {hint && <p className="text-[11px] text-[var(--text-muted)] mt-1">{hint}</p>}
    </div>
  );
}

// ── Section wrapper ─────────────────────────────────────────
function Section({ title, icon, iconColor = 'text-[var(--color-accent)]', iconBg = 'bg-[var(--color-accent-bg)]', children }: {
  title: string; icon: React.ReactNode; iconColor?: string; iconBg?: string; children: React.ReactNode;
}) {
  return (
    <div className="card glass-noise p-6">
      <div className="flex items-center gap-2.5 mb-6">
        <div className={`w-8 h-8 rounded-lg ${iconBg} flex items-center justify-center`}>
          <span className={iconColor}>{icon}</span>
        </div>
        <h2 className="text-lg font-semibold text-[var(--text-primary)]" style={displayFont}>{title}</h2>
      </div>
      {children}
    </div>
  );
}

// ── Tab definition ──────────────────────────────────────────
const TABS = [
  { id: 'profile',       icon: User },
  { id: 'security',      icon: Shield },
  { id: 'notifications', icon: Bell },
  { id: 'privacy',       icon: ShieldCheck },
  { id: 'billing',       icon: CreditCard },
  { id: 'danger',        icon: AlertTriangle },
] as const;

type TabId = (typeof TABS)[number]['id'];

// ═══════════════════════════════════════════════════════════
// Settings Page
// ═══════════════════════════════════════════════════════════
export default function SettingsPage() {
  const t  = useTranslations('dashboard.settings');
  const tc = useTranslations('dashboard.common');
  const router = useRouter();
  const { isAuthenticated, isLoading: authLoading, user, logout, refreshUser } = useAuth();
  const { toast } = useToast();
  const workspace = useWorkspace();
  const [activeTab, setActiveTab] = useState<TabId>('profile');
  useEffect(() => {
    const tab = new URLSearchParams(window.location.search).get('tab');
    if (tab === 'security' || tab === 'notifications') setActiveTab(tab);
  }, []);

  // ── Profile state ─────────────────────────────────────────
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [avatarUrl, setAvatarUrl] = useState<string | null>(null);
  const [savingProfile, setSavingProfile] = useState(false);
  const avatarInputRef = useRef<HTMLInputElement>(null);

  // ── Password state ────────────────────────────────────────
  const [needsWalletSignature, setNeedsWalletSignature] = useState(false);
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [savingPassword, setSavingPassword] = useState(false);

  // ── API key state (multi-key) ─────────────────────────────
  const [copiedField, setCopiedField] = useState<string | null>(null);
  const [apiKeys, setApiKeys] = useState<Array<{
    id: string; label: string; prefix: string; scopes?: string[];
    lastUsedAt: string | null; revokedAt: string | null; createdAt: string;
    requestsToday: number; requestsThisWeek: number;
  }>>([]);
  const [apiKeysLoading, setApiKeysLoading] = useState(false);
  const [keyAccess, setKeyAccess] = useState('read');
  const [newKeyLabel, setNewKeyLabel] = useState('');
  const [creatingKey, setCreatingKey] = useState(false);
  const [newlyCreatedKey, setNewlyCreatedKey] = useState<{ id: string; key: string; label: string } | null>(null);
  const [revokingKeyId, setRevokingKeyId] = useState<string | null>(null);
  const [editingKeyId, setEditingKeyId] = useState<string | null>(null);
  const [editingLabel, setEditingLabel] = useState('');

  const [alerts, setAlerts] = useState<AlertPreferences | null>(null);
  const [savingAlert, setSavingAlert] = useState(false);
  const [alertError, setAlertError] = useState(false);
  const [retryAlerts, setRetryAlerts] = useState(0);
  const [permission, setPermission] = useState<NotificationPermission | 'unsupported'>('unsupported');
  const alertVersion = useRef(0);

  useEffect(() => {
    if (!isAuthenticated || activeTab !== 'notifications') return;
    const version = ++alertVersion.current;
    const checkPermission = () => setPermission(typeof Notification === 'undefined' ? 'unsupported' : Notification.permission);
    checkPermission();
    window.addEventListener('focus', checkPermission);
    setAlerts(null);
    setSavingAlert(false);
    setAlertError(false);
    api.getNotificationPreferences().then(res => {
      if (version !== alertVersion.current) return;
      if (res.success) setAlerts(res.data);
      else setAlertError(true);
    }).catch(() => { if (version === alertVersion.current) setAlertError(true); });
    return () => { alertVersion.current = version + 1; window.removeEventListener('focus', checkPermission); };
  }, [activeTab, isAuthenticated, user?.id, retryAlerts]);

  async function changeAlert(key: keyof AlertPreferences, enabled: boolean) {
    if (savingAlert || !alerts) return;
    const version = alertVersion.current;
    setSavingAlert(true);
    try {
      if (key === 'browserAlerts' && enabled) {
        const result = await Notification.requestPermission();
        if (version !== alertVersion.current) return;
        setPermission(result);
        if (result !== 'granted') {
          toast('info', 'Allow notifications in your browser settings to receive alerts here.');
          return;
        }
      }
      const res = await api.updateNotificationPreferences({ [key]: enabled });
      if (!res.success) throw new Error();
      if (version === alertVersion.current) setAlerts(res.data);
    } catch {
      if (version === alertVersion.current) toast('error', 'Could not save your notification preference');
    } finally {
      if (version === alertVersion.current) setSavingAlert(false);
    }
  }

  // ── Privacy prefs ─────────────────────────────────────────
  const [analyticsEnabled, setAnalyticsEnabled] = useState(false);
  const [doNotTrack, setDoNotTrack] = useState(false);

  // ── Billing/profile data ──────────────────────────────────
  const [profile, setProfile] = useState<{
    tier: string; aiCreditsBalance: number; createdAt: string; agentCount?: number;
  } | null>(null);

  // ── Referral state ────────────────────────────────────────
  const [referralCode, setReferralCode] = useState<string | null>(null);
  const [referralShareLink, setReferralShareLink] = useState('');
  const [referralStats, setReferralStats] = useState<{
    totalReferred: number; totalEarned: number; rewardPerReferral: number;
    referrals: Array<{ username: string; date: string; rewardClaimed: boolean }>;
  } | null>(null);
  const referralRewardLabel = `${(referralStats?.rewardPerReferral ?? REFERRAL_REWARD_AI_CREDITS).toLocaleString()} AI Credits`;
  const [claimingRewards, setClaimingRewards] = useState(false);

  // ── Danger state ──────────────────────────────────────────
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [deletePassword, setDeletePassword] = useState('');
  const [showDeletePassword, setShowDeletePassword] = useState(false);
  const [exporting, setExporting] = useState(false);

  // ── Initialise from user context ─────────────────────────
  useEffect(() => {
    if (user) {
      setUsername(user.username ?? '');
      setEmail(user.email ?? '');
      setAvatarUrl(user.avatarUrl ?? null);
    }
  }, [user]);

  // ── Load API keys ─────────────────────────────────────────
  useEffect(() => {
    if (!isAuthenticated) return;
    setApiKeysLoading(true);
    api.listApiKeys().then((res) => {
      if (res.success) setApiKeys(res.data.filter((k) => !k.revokedAt));
    }).finally(() => setApiKeysLoading(false));
  }, [isAuthenticated]);

  // ── Load full profile + referral data ─────────────────────
  useEffect(() => {
    if (!isAuthenticated) return;
    api.getProfile().then((res) => {
      if (res.success) {
        setProfile({
          tier: res.data.tier,
          aiCreditsBalance: res.data.aiCreditsBalance,
          createdAt: res.data.createdAt,
          agentCount: res.data.agentCount,
        });
      }
    });
    api.getReferralCode().then((res) => {
      if (res.success) { setReferralCode(res.data.referralCode); setReferralShareLink(res.data.shareLink); }
    });
    api.getReferralStats().then((res) => {
      if (res.success) setReferralStats(res.data);
    });
  }, [isAuthenticated]);

  useEffect(() => {
    const syncConsent = () => {
      setAnalyticsEnabled(hasAnalyticsConsent());
      setDoNotTrack(isDoNotTrackEnabled());
    };
    syncConsent();
    window.addEventListener(ANALYTICS_CONSENT_EVENT, syncConsent);
    return () => window.removeEventListener(ANALYTICS_CONSENT_EVENT, syncConsent);
  }, []);

  // ── Helpers ───────────────────────────────────────────────
  function copy(text: string, field: string) {
    navigator.clipboard.writeText(text).catch(() => {
      const ta = document.createElement('textarea');
      ta.value = text; ta.style.position = 'fixed'; ta.style.opacity = '0';
      document.body.appendChild(ta); ta.select(); document.execCommand('copy'); document.body.removeChild(ta);
    }).finally(() => {
      setCopiedField(field);
      setTimeout(() => setCopiedField(null), 2000);
    });
  }

  // ── Save profile ──────────────────────────────────────────
  async function handleSaveProfile() {
    if (!user) return;
    if (!username.trim()) { toast('error', 'Username is required'); return; }
    setSavingProfile(true);
    try {
      const updates: { username?: string; email?: string; avatarUrl?: string | null } = {};
      if (username !== user.username) updates.username = username;
      if (avatarUrl !== user.avatarUrl) updates.avatarUrl = avatarUrl;
      if (!Object.keys(updates).length) { toast('info', 'No changes to save'); return; }
      const res = await api.updateProfile(updates);
      if (res.success) {
        toast('success', 'Profile updated');
        await refreshUser();
      } else toast('error', res.error || 'Failed to update profile');
    } catch { toast('error', 'Failed to update profile'); }
    finally { setSavingProfile(false); }
  }

  function handleAvatarFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 2 * 1024 * 1024) { toast('error', 'Image must be under 2 MB'); return; }
    const reader = new FileReader();
    reader.onload = () => setAvatarUrl(reader.result as string);
    reader.readAsDataURL(file);
  }

  // ── Save password ─────────────────────────────────────────
  const firstWalletPassword = Boolean(user?.signInWallet && user.hasPassword === false);
  async function handleChangePassword() {
    if (!firstWalletPassword && !currentPassword) { toast('error', 'Enter your current password'); return; }
    if (!isStrongPassword(newPassword)) {
      toast('error', 'New password must include 8+ characters, uppercase, lowercase, number, and special character');
      return;
    }
    if (newPassword !== confirmPassword) { toast('error', 'Passwords do not match'); return; }
    setSavingPassword(true);
    try {
      const res = firstWalletPassword ? await api.setWalletPassword(newPassword) : await api.updateProfile({ currentPassword, newPassword });
      if (res.success) {
        toast('success', firstWalletPassword ? 'Password set. Sign in again to continue.' : 'Password changed');
        if (firstWalletPassword) { window.location.assign('/login?return=%2Fdashboard%2Fsettings%3Ftab%3Dsecurity'); return; }
        setCurrentPassword(''); setNewPassword(''); setConfirmPassword('');
      } else {
        if (res.code === 'WALLET_SIGNATURE_REQUIRED') setNeedsWalletSignature(true);
        toast('error', res.error || 'Failed to change password');
      }
    } catch { toast('error', 'Failed to change password'); }
    finally { setSavingPassword(false); }
  }

  function handleAnalyticsConsent(enabled: boolean) {
    const consent = persistAnalyticsConsent(enabled);
    setAnalyticsEnabled(consent.analytics);
    if (enabled && !consent.analytics) {
      toast('info', 'Analytics remains disabled because your browser sends Do Not Track.');
      return;
    }
    toast('success', consent.analytics ? 'Optional analytics enabled' : 'Optional analytics disabled');
  }

  // ── Delete account ────────────────────────────────────────
  async function handleDeleteAccount() {
    if (!deletePassword) { toast('error', 'Enter your password to confirm'); return; }
    setDeleting(true);
    try {
      const res = await api.deleteAccount(deletePassword);
      if (res.success) { clearToken(); await logout().catch(() => {}); router.push('/'); }
      else { toast('error', res.error || 'Failed to delete account'); setDeleting(false); }
    } catch { toast('error', 'Failed to delete account. Please try again.'); setDeleting(false); }
  }

  // ── Auth guards ───────────────────────────────────────────
  if (authLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="text-center">
          <div className="w-10 h-10 rounded-full border-2 border-[var(--color-accent)] border-t-transparent animate-spin mx-auto mb-3" />
          <p className="text-sm text-[var(--text-secondary)]">{tc('loading')}</p>
        </div>
      </div>
    );
  }

  if (!isAuthenticated) {
    router.replace('/login');
    return null;
  }

  const avatarColor = getAvatarColor(user?.username ?? 'U');
  const tier = profile?.tier ?? user?.tier ?? 'free';

  // ── Render ────────────────────────────────────────────────
  return (
    <motion.div
      className="min-h-full p-5 sm:p-8 relative"
      variants={pageVariants}
      initial="hidden"
      animate="visible"
    >
      <div className="max-w-4xl mx-auto relative">
        {/* ── Page header ─────────────────────────────────── */}
        <div className="mb-8">
          <p className="mb-2 text-[11px] font-semibold uppercase tracking-[0.2em] text-[var(--text-muted)]">{t('eyebrow')}</p>
          <h1 className="text-3xl font-bold tracking-tight text-[var(--text-primary)]" style={displayFont}>{t('heading')}</h1>
          <p className="text-sm mt-2 text-[var(--text-secondary)]">{t('subheading')}</p>
          <Link href="/dashboard/settings/connections" className="mt-3 inline-flex items-center gap-2 text-sm font-medium text-[var(--color-accent)]">Connected AI apps <ArrowRight size={14} /></Link>
        </div>

        <div className="flex flex-col lg:flex-row gap-6">
          {/* ── Sidebar tabs ──────────────────────────────── */}
          <WorkspacePortal><nav aria-label={t("heading")} className={workspace ? "w-full" : "lg:w-52 flex-shrink-0"}>
            <div className={workspace ? "space-y-1" : "card glass-noise p-2 space-y-0.5 lg:sticky lg:top-6"}>
              {/* User info */}
              <div className="flex items-center gap-3 px-3 py-3 mb-1 border-b border-[var(--border-default)]">
                {avatarUrl ? (
                  <Image src={avatarUrl} alt={user?.username ?? ''} width={36} height={36} className="w-9 h-9 rounded-xl object-cover flex-shrink-0" unoptimized />
                ) : (
                  <div
                    className="w-9 h-9 rounded-xl flex items-center justify-center flex-shrink-0 font-bold text-base"
                    style={{ backgroundColor: avatarColor + '20', color: avatarColor, border: `1px solid ${avatarColor}30` }}
                  >
                    {(user?.username ?? 'U').charAt(0).toUpperCase()}
                  </div>
                )}
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-[var(--text-primary)] truncate">{user?.username}</p>
                  <TierBadge tier={tier} />
                </div>
              </div>

              {TABS.map(({ id, icon: Icon }) => (
                <button
                  key={id}
                  aria-current={activeTab === id ? "page" : undefined}
                  onClick={() => { setActiveTab(id); workspace?.closeSidebar(); }}
                  className={`w-full flex items-center gap-2.5 px-3 py-2.5 rounded-lg text-sm font-medium transition-all duration-150 cursor-pointer text-left ${
                    activeTab === id
                      ? id === 'danger'
                        ? 'bg-[var(--color-destructive-bg)] text-[var(--color-destructive)]'
                        : 'bg-[var(--primary-500)]/10 text-[var(--primary-400)]'
                      : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-card)]'
                  }`}
                >
                  <Icon size={15} className={activeTab === id && id === 'danger' ? 'text-[var(--color-destructive)]' : undefined} />
                  {t(`tabs.${id}`)}
                </button>
              ))}
            </div>
          </nav></WorkspacePortal>

          {/* ── Tab content ───────────────────────────────── */}
          <div className="flex-1 min-w-0">
            <AnimatePresence mode="wait">
              <motion.div
                key={activeTab}
                variants={tabContentVariants}
                initial="hidden"
                animate="visible"
                exit="hidden"
                className="space-y-5"
              >

                {/* ════════════════════════════════════════
                    PROFILE TAB
                    ════════════════════════════════════════ */}
                {activeTab === 'profile' && (
                  <>
                    <Section title={t('profile.sectionTitle')} icon={<User size={16} />}>
                      {/* Avatar */}
                      <div className="flex items-center gap-4 mb-6 pb-6 border-b border-[var(--border-default)]">
                        <div className="relative flex-shrink-0 group">
                          {avatarUrl ? (
                            <Image
                              src={avatarUrl}
                              alt={user?.username ?? 'Avatar'}
                              width={64}
                              height={64}
                              className="w-16 h-16 rounded-2xl object-cover shadow-lg"
                              unoptimized
                            />
                          ) : (
                            <div
                              className="w-16 h-16 rounded-2xl flex items-center justify-center text-2xl font-bold shadow-lg"
                              style={{ backgroundColor: avatarColor + '20', color: avatarColor, border: `1px solid ${avatarColor}30` }}
                            >
                              {(user?.username ?? 'U').charAt(0).toUpperCase()}
                            </div>
                          )}
                          {/* Upload overlay */}
                          <button
                            onClick={() => avatarInputRef.current?.click()}
                            className="absolute inset-0 rounded-2xl bg-black/50 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center cursor-pointer"
                            title="Upload avatar"
                          >
                            <RefreshCw size={16} className="text-white" />
                          </button>
                          <input
                            ref={avatarInputRef}
                            type="file"
                            accept="image/*"
                            className="hidden"
                            onChange={handleAvatarFile}
                          />
                        </div>
                        <div>
                          <p className="text-sm font-semibold text-[var(--text-primary)]">{user?.username}</p>
                          <p className="text-xs text-[var(--text-muted)] mt-0.5">{user?.email}</p>
                          <div className="flex items-center gap-2 mt-1.5">
                            <TierBadge tier={tier} />
                            {profile?.createdAt && (
                              <span className="text-[10px] text-[var(--text-muted)]">
                                Joined {new Date(profile.createdAt).toLocaleDateString('en-US', { month: 'short', year: 'numeric' })}
                              </span>
                            )}
                          </div>
                          <div className="flex items-center gap-2 mt-2">
                            <button
                              onClick={() => avatarInputRef.current?.click()}
                              className="text-[11px] text-[var(--color-accent)] hover:underline cursor-pointer"
                            >
                              {avatarUrl ? t('profile.changePhoto') : t('profile.uploadPhoto')}
                            </button>
                            {avatarUrl && (
                              <button
                                onClick={() => setAvatarUrl(null)}
                                className="text-[11px] text-[var(--color-destructive)] hover:underline cursor-pointer"
                              >
                                {tc('delete')}
                              </button>
                            )}
                          </div>
                        </div>
                      </div>

                      {/* Edit fields */}
                      <div className="space-y-4">
                        <Field label={t('profile.usernameLabel')} value={username} onChange={setUsername} placeholder="your_username" hint={t('profile.usernameHint')} />
                        <div><p className="text-xs text-[var(--text-muted)]">{t('profile.emailLabel')}</p><p className="text-sm text-[var(--text-primary)]">{email || <button className="underline" onClick={() => setActiveTab('security')}>Add a verified email</button>}</p></div>
                        <button
                          onClick={handleSaveProfile}
                          disabled={savingProfile}
                          className="clay-btn-primary flex items-center gap-2 px-5 py-2.5 text-sm cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                        >
                          {savingProfile ? <Loader2 size={14} className="animate-spin" /> : <Save size={14} />}
                          {savingProfile ? t('profile.saving') : t('profile.saveChanges')}
                        </button>
                      </div>
                    </Section>

                    {/* Connected Wallet — the wallet_address column is
                        populated automatically by the first successful
                        on-chain payment (features.ts subscribe/addon).
                        Disconnect just clears it; the next payment re-links
                        whichever wallet signs it. */}
                    <Section title={t('profile.walletTitle')} icon={<Wallet size={16} />}>
                      {user?.walletAddress ? (
                        <div className="space-y-3">
                          <p className="text-xs text-[var(--text-muted)]">
                            Linked automatically from your first on-chain payment. Used when paying with SOL, USDC, or $HATCHER.
                          </p>
                          <div className="flex items-center gap-2">
                            <div className="flex-1 h-10 px-3 rounded-lg text-sm bg-[var(--bg-card)] border border-[var(--border-default)] flex items-center truncate font-mono tracking-wider text-[var(--text-primary)]">
                              {user.walletAddress}
                            </div>
                            <button
                              onClick={() => copy(user.walletAddress ?? '', 'wallet')}
                              className="h-10 w-10 rounded-lg border border-[var(--border-default)] bg-[var(--bg-card)] hover:bg-[var(--bg-hover)] flex items-center justify-center transition-colors cursor-pointer flex-shrink-0"
                              title="Copy address"
                            >
                              {copiedField === 'wallet' ? <Check size={14} className="text-[var(--color-success)]" /> : <Copy size={14} className="text-[var(--text-muted)]" />}
                            </button>
                            <a
                              href={`https://solscan.io/account/${user.walletAddress}`}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="h-10 px-3 rounded-lg border border-[var(--border-default)] bg-[var(--bg-card)] hover:bg-[var(--bg-hover)] flex items-center gap-1.5 text-xs text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors flex-shrink-0"
                              title="View on Solscan"
                            >
                              Solscan
                            </a>
                          </div>
                          <button
                            onClick={async () => {
                              const res = await api.disconnectWallet();
                              if (res.success) {
                                await refreshUser();
                                toast('success', 'Wallet disconnected');
                              } else {
                                toast('error', res.error ?? 'Failed to disconnect wallet');
                              }
                            }}
                            className="text-xs text-[var(--color-destructive)] hover:opacity-80 transition-colors"
                          >
                            Disconnect wallet
                          </button>
                        </div>
                      ) : (
                        <p className="text-sm text-[var(--text-secondary)]">
                          No wallet linked yet. Your Solana wallet connects automatically the first time you make an on-chain payment from the billing page.
                        </p>
                      )}
                    </Section>

                    {/* Referral */}
                    <Section title={t('profile.referralTitle')} icon={<Gift size={16} />} iconColor="text-[var(--color-success)]" iconBg="bg-[var(--color-success-bg)]">
                      <p className="text-sm text-[var(--text-secondary)] mb-5 leading-relaxed">
                        {t('profile.referralDesc', { credit: referralRewardLabel })}
                      </p>
                      {referralCode && (
                        <div className="space-y-3 mb-5">
                          {[
                            { label: 'Referral Code', value: referralCode, field: 'refCode', mono: true },
                            { label: 'Share Link', value: referralShareLink, field: 'refLink', mono: false },
                          ].map(({ label, value, field, mono }) => (
                            <div key={field}>
                              <label className="text-xs font-medium text-[var(--text-muted)] mb-1.5 block">{label}</label>
                              <div className="flex items-center gap-2">
                                <div className={`flex-1 h-10 px-3 rounded-lg text-sm bg-[var(--bg-card)] border border-[var(--border-default)] flex items-center truncate ${mono ? 'font-mono tracking-wider text-[var(--text-primary)]' : 'text-[var(--text-secondary)]'}`}>
                                  {value}
                                </div>
                                <button onClick={() => copy(value, field)} className="h-10 w-10 rounded-lg border border-[var(--border-default)] bg-[var(--bg-card)] hover:bg-[var(--bg-hover)] flex items-center justify-center transition-colors cursor-pointer flex-shrink-0">
                                  {copiedField === field ? <Check size={14} className="text-[var(--color-success)]" /> : <Copy size={14} className="text-[var(--text-muted)]" />}
                                </button>
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                      {referralStats && (
                        <div className="space-y-3">
                          <div className="flex gap-3">
                            {[
                              { label: 'Referred', value: String(referralStats.totalReferred), icon: <Users size={12} />, color: 'text-[var(--text-primary)]' },
                              { label: 'Earned', value: `${referralStats.totalEarned.toLocaleString()} AI`, icon: <Gift size={12} />, color: 'text-[var(--color-success)]' },
                            ].map(({ label, value, icon, color }) => (
                              <div key={label} className="flex-1 rounded-xl bg-[var(--bg-card)] border border-[var(--border-default)] p-3 text-center">
                                <div className="flex items-center justify-center gap-1.5 mb-1 text-[var(--text-muted)]">{icon}<span className="text-[10px] font-medium uppercase tracking-wider">{label}</span></div>
                                <p className={`text-xl font-bold ${color}`}>{value}</p>
                              </div>
                            ))}
                          </div>
                          {referralStats.referrals.some((r) => !r.rewardClaimed) && (
                            <button
                              onClick={async () => {
                                setClaimingRewards(true);
                                try {
                                  const res = await api.claimReferralRewards();
                                  if (res.success) {
                                    toast('success', res.data.message);
                                    const s = await api.getReferralStats();
                                    if (s.success) setReferralStats(s.data);
                                  } else toast('error', res.error || 'Failed to claim rewards');
                                } catch { toast('error', 'Failed to claim rewards'); }
                                finally { setClaimingRewards(false); }
                              }}
                              disabled={claimingRewards}
                              className="w-full h-9 rounded-lg text-sm font-medium text-[var(--bg-base)] bg-[var(--color-success)] hover:opacity-90 disabled:opacity-50 transition-colors flex items-center justify-center gap-2 cursor-pointer"
                            >
                              {claimingRewards ? <><Loader2 size={13} className="animate-spin" />Claiming...</> : <><Gift size={13} />Claim Pending Rewards</>}
                            </button>
                          )}
                        </div>
                      )}
                    </Section>
                  </>
                )}

                {/* ════════════════════════════════════════
                    SECURITY TAB
                    ════════════════════════════════════════ */}
                {activeTab === 'security' && (
                  <>
                    {user && user.email === null && <WalletEmailForm onVerified={refreshUser} />}
                    <p className="text-sm">{user?.emailVerified ? 'Verified email: ' + user.email : user?.email ? 'Email verification pending' : 'No email attached'}</p>
                    {user?.googleConnected ? <p role="status">Google is connected to this account.</p> : <GoogleSignIn
                      intent="link"
                      returnPath="/dashboard/settings?tab=security"
                      showUnavailable={process.env.NEXT_PUBLIC_SITE_URL?.startsWith('http://localhost')}
                    />}
                    {/* Change Password */}
                    <Section title={firstWalletPassword ? 'Set your first password' : t('security.changePasswordTitle')} icon={<Lock size={16} />}>
                      <div className="space-y-4">
                        {needsWalletSignature && firstWalletPassword && <IncentivSignIn returnPath="/dashboard/settings?tab=security" />}
                        {!firstWalletPassword && <Field label={t('security.currentPassword')} value={currentPassword} onChange={setCurrentPassword} type="password" placeholder={t('security.currentPasswordPlaceholder')} />}
                        <div className="grid sm:grid-cols-2 gap-4">
                          <Field label={t('security.newPassword')} value={newPassword} onChange={setNewPassword} type="password" placeholder={t('security.newPasswordPlaceholder')} />
                          <Field label={t('security.confirmPassword')} value={confirmPassword} onChange={setConfirmPassword} type="password" placeholder={t('security.confirmPasswordPlaceholder')} />
                        </div>
                        <button
                          onClick={handleChangePassword}
                          disabled={savingPassword || (!firstWalletPassword && !currentPassword) || !newPassword || !confirmPassword}
                          className="clay-btn-primary flex items-center gap-2 px-5 py-2.5 text-sm cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                        >
                          {savingPassword ? <Loader2 size={14} className="animate-spin" /> : <Shield size={14} />}
                          {savingPassword ? t('security.changing') : firstWalletPassword ? 'Set password' : t('security.changePasswordBtn')}
                        </button>
                      </div>
                    </Section>

                    {/* API Keys (multi-key) */}
                    <Section title={t('security.apiKeysTitle')} icon={<Key size={16} />}>
                      <div className="flex items-start justify-between gap-4 mb-5">
                        <p className="text-sm text-[var(--text-secondary)] leading-relaxed">
                          Create multiple API keys for programmatic access. Each key uses the <code className="font-mono text-xs bg-[var(--bg-card)] px-1.5 py-0.5 rounded text-[var(--color-accent)]">hk_</code> prefix.
                          The full key is shown <span className="text-[var(--color-warning)] font-medium">only once</span> at creation.
                        </p>
                        <Link
                          href="/dashboard/settings/api-keys"
                          className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--color-accent)] hover:opacity-80 transition-colors whitespace-nowrap flex-shrink-0"
                        >
                          {t('security.manageKeys')} <ArrowRight size={12} />
                        </Link>
                      </div>

                      {/* Newly created key — one-time reveal */}
                      {newlyCreatedKey && (
                        <div className="mb-5 p-4 rounded-xl bg-[var(--color-success-bg)] border border-[var(--color-success-border)]">
                          <p className="text-xs font-semibold text-[var(--color-success)] mb-2 uppercase tracking-wider">New key created — copy it now!</p>
                          <p className="text-xs text-[var(--text-muted)] mb-2">{newlyCreatedKey.label}</p>
                          <div className="flex items-center gap-2">
                            <div className="flex-1 h-9 px-3 rounded-lg bg-[var(--bg-card)] border border-[var(--color-success-border)] flex items-center font-mono text-xs tracking-wider text-[var(--text-primary)] overflow-hidden">
                              {newlyCreatedKey.key}
                            </div>
                            <button
                              onClick={() => copy(newlyCreatedKey.key, 'newKey')}
                              className="h-9 w-9 rounded-lg border border-[var(--color-success-border)] bg-[var(--bg-card)] hover:bg-[var(--bg-hover)] flex items-center justify-center transition-colors cursor-pointer flex-shrink-0"
                            >
                              {copiedField === 'newKey' ? <Check size={13} className="text-[var(--color-success)]" /> : <Copy size={13} className="text-[var(--color-success)]" />}
                            </button>
                            <button
                              onClick={() => setNewlyCreatedKey(null)}
                              className="h-9 w-9 rounded-lg border border-[var(--border-default)] bg-[var(--bg-card)] hover:bg-[var(--bg-hover)] flex items-center justify-center transition-colors cursor-pointer flex-shrink-0"
                              title="Dismiss"
                            >
                              <Trash2 size={13} className="text-[var(--text-muted)]" />
                            </button>
                          </div>
                        </div>
                      )}

                      {/* Existing keys list */}
                      {apiKeysLoading ? (
                        <div className="flex items-center gap-2 py-4 text-[var(--text-muted)] text-sm">
                          <Loader2 size={14} className="animate-spin" />Loading keys...
                        </div>
                      ) : apiKeys.length === 0 ? (
                        <p className="text-sm text-[var(--text-muted)] py-3 mb-4">No API keys yet. Create one below.</p>
                      ) : (
                        <div className="space-y-2 mb-5">
                          {apiKeys.map((k) => (
                            <div key={k.id} className="rounded-xl bg-[var(--bg-card)] border border-[var(--border-default)] p-3">
                              <div className="flex items-start justify-between gap-3">
                                <div className="min-w-0 flex-1">
                                  {editingKeyId === k.id ? (
                                    <div className="flex items-center gap-2">
                                      <input
                                        className="input h-7 px-2 text-xs flex-1"
                                        value={editingLabel}
                                        onChange={(e) => setEditingLabel(e.target.value)}
                                        onKeyDown={async (e) => {
                                          if (e.key === 'Enter') {
                                            const res = await api.renameApiKey(k.id, editingLabel);
                                            if (res.success) {
                                              setApiKeys((prev) => prev.map((x) => x.id === k.id ? { ...x, label: editingLabel } : x));
                                              toast('success', 'Key renamed');
                                            }
                                            setEditingKeyId(null);
                                          } else if (e.key === 'Escape') {
                                            setEditingKeyId(null);
                                          }
                                        }}
                                        autoFocus
                                      />
                                      <button
                                        onClick={async () => {
                                          const res = await api.renameApiKey(k.id, editingLabel);
                                          if (res.success) {
                                            setApiKeys((prev) => prev.map((x) => x.id === k.id ? { ...x, label: editingLabel } : x));
                                            toast('success', 'Key renamed');
                                          }
                                          setEditingKeyId(null);
                                        }}
                                        className="h-7 px-2 text-xs rounded-lg bg-[var(--color-accent-bg)] text-[var(--color-accent)] hover:opacity-85 transition-colors cursor-pointer"
                                      >Save</button>
                                    </div>
                                  ) : (
                                    <button
                                      onClick={() => { setEditingKeyId(k.id); setEditingLabel(k.label); }}
                                      className="text-sm font-medium text-[var(--text-primary)] hover:text-[var(--color-accent)] transition-colors text-left cursor-pointer"
                                      title="Click to rename"
                                    >{k.label}</button>
                                  )}
                                  <div className="flex items-center gap-3 mt-1 flex-wrap">
                                    <code className="text-[11px] font-mono text-[var(--text-muted)]">{k.prefix} · {keyAccessLabel(k.scopes)}</code>
                                    <span className="text-[11px] text-[var(--text-muted)]">
                                      {k.requestsToday} req today · {k.requestsThisWeek} this week
                                    </span>
                                    {k.lastUsedAt && (
                                      <span className="text-[11px] text-[var(--text-muted)]">
                                        Last used {new Date(k.lastUsedAt).toLocaleDateString()}
                                      </span>
                                    )}
                                  </div>
                                </div>
                                <div className="flex items-center gap-1 flex-shrink-0">
                                  <button
                                    onClick={() => copy(k.prefix, `key-${k.id}`)}
                                    className="h-7 w-7 rounded-lg border border-[var(--border-default)] bg-[var(--bg-card)] hover:bg-[var(--bg-card)] flex items-center justify-center transition-colors cursor-pointer"
                                    title="Copy prefix"
                                  >
                                    {copiedField === `key-${k.id}` ? <Check size={12} className="text-[var(--color-success)]" /> : <Copy size={12} className="text-[var(--text-muted)]" />}
                                  </button>
                                  <button
                                    disabled={revokingKeyId === k.id}
                                    onClick={async () => {
                                      setRevokingKeyId(k.id);
                                      try {
                                        const res = await api.revokeApiKey(k.id);
                                        if (res.success) {
                                          setApiKeys((prev) => prev.filter((x) => x.id !== k.id));
                                          toast('success', 'API key revoked');
                                        } else toast('error', 'Failed to revoke key');
                                      } catch { toast('error', 'Failed to revoke key'); }
                                      finally { setRevokingKeyId(null); }
                                    }}
                                    className="h-7 w-7 rounded-lg border border-[var(--color-destructive-border)] bg-[var(--color-destructive-bg)] hover:opacity-85 flex items-center justify-center transition-colors cursor-pointer disabled:opacity-40"
                                    title="Revoke key"
                                  >
                                    {revokingKeyId === k.id ? <Loader2 size={12} className="animate-spin text-[var(--color-destructive)]" /> : <Trash2 size={12} className="text-[var(--color-destructive)]" />}
                                  </button>
                                </div>
                              </div>
                            </div>
                          ))}
                        </div>
                      )}

                      {/* Create new key */}
                      <KeyAccess value={keyAccess} onChange={setKeyAccess} />
                      <div className="flex items-center gap-2">
                        <input
                          className="input h-9 px-3 text-sm flex-1"
                          placeholder='Label (e.g. "Production")'
                          value={newKeyLabel}
                          onChange={(e) => setNewKeyLabel(e.target.value)}
                          onKeyDown={async (e) => {
                            if (e.key !== 'Enter' || !newKeyLabel.trim() || creatingKey) return;
                            setCreatingKey(true);
                            try {
                              const res = await api.createApiKey(newKeyLabel.trim(), keyAccess.split(','));
                              if (res.success) {
                                setNewlyCreatedKey({ id: res.data.id, key: res.data.key, label: res.data.label });
                                setApiKeys((prev) => [{ id: res.data.id, label: res.data.label, prefix: res.data.prefix, scopes: res.data.scopes, lastUsedAt: null, revokedAt: null, createdAt: res.data.createdAt, requestsToday: 0, requestsThisWeek: 0 }, ...prev]);
                                setNewKeyLabel(''); setKeyAccess('read');
                                toast('success', 'API key created');
                              } else toast('error', res.error || 'Failed to create key');
                            } catch { toast('error', 'Failed to create key'); }
                            finally { setCreatingKey(false); }
                          }}
                          maxLength={64}
                        />
                        <button
                          disabled={creatingKey}
                          onClick={async () => {
                            if (!newKeyLabel.trim()) { toast('error', 'Enter a label for this key'); return; }
                            setCreatingKey(true);
                            try {
                              const res = await api.createApiKey(newKeyLabel.trim(), keyAccess.split(','));
                              if (res.success) {
                                setNewlyCreatedKey({ id: res.data.id, key: res.data.key, label: res.data.label });
                                setApiKeys((prev) => [{ id: res.data.id, label: res.data.label, prefix: res.data.prefix, scopes: res.data.scopes, lastUsedAt: null, revokedAt: null, createdAt: res.data.createdAt, requestsToday: 0, requestsThisWeek: 0 }, ...prev]);
                                setNewKeyLabel(''); setKeyAccess('read');
                                toast('success', 'API key created');
                              } else toast('error', res.error || 'Failed to create key');
                            } catch { toast('error', 'Failed to create key'); }
                            finally { setCreatingKey(false); }
                          }}
                          className="clay-btn-primary flex items-center gap-1.5 px-4 py-2 text-sm cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed whitespace-nowrap"
                        >
                          {creatingKey ? <Loader2 size={13} className="animate-spin" /> : <Key size={13} />}
                          {creatingKey ? t('security.creating') : t('security.createKey')}
                        </button>
                      </div>
                      <p className="text-[11px] text-[var(--text-muted)] mt-2">Up to 10 active keys. New keys default to read only.</p>
                    </Section>
                  </>
                )}

                {/* ════════════════════════════════════════
                    NOTIFICATIONS TAB
                    ════════════════════════════════════════ */}
                {activeTab === 'notifications' && (
                  <Section title={t('notifications.sectionTitle')} icon={<Bell size={16} />}>
                    {alertError ? (
                      <button type="button" onClick={() => setRetryAlerts(n => n + 1)}>Retry loading notifications</button>
                    ) : ([
                      ['weeklyDigest', 'Weekly Digest', 'Get a Monday summary of last week’s agent messages at your verified email address.'],
                      ['browserAlerts', 'Browser Notifications', 'Get an alert when your agent replies while the chat is open in a background tab.'],
                      ['agentAlerts', 'Agent Alerts', 'Receive agent emails and mobile notifications for replies and changes in status.'],
                      ['billingAlerts', 'Billing Alerts', 'Show optional subscription expiry reminders in Hatcher. This does not change receipts or payment failure notices.'],
                    ] as const).map(([key, label, description]) => (
                      <div key={key} className="flex items-center justify-between gap-4 p-3">
                        <div>
                          <p className="text-sm font-medium text-[var(--text-primary)]">{label}</p>
                          <p className="text-xs mt-0.5 text-[var(--text-muted)]">{description}</p>
                          {key === 'browserAlerts' && alerts?.browserAlerts && permission === 'default' && (
                            <button type="button" className="text-xs underline" disabled={savingAlert}
                              onClick={() => changeAlert('browserAlerts', true)}>Allow on this device</button>
                          )}
                          {key === 'browserAlerts' && permission !== 'granted' && (
                            <p className="text-xs mt-1 text-[var(--text-secondary)]">
                              {permission === 'unsupported' ? 'Unavailable in this browser.' :
                                permission === 'denied' ? 'Blocked here. Allow notifications in your browser settings.' :
                                'Permission is required on each device.'}
                            </p>
                          )}
                        </div>
                        <Toggle checked={!!alerts?.[key]} label={label}
                          disabled={!alerts || savingAlert || (key === 'browserAlerts' && !alerts.browserAlerts && (permission === 'unsupported' || permission === 'denied'))}
                          onChange={value => changeAlert(key, value)} />
                      </div>
                    ))}
                  </Section>
                )}

                {/* ════════════════════════════════════════
                    PRIVACY TAB
                    ════════════════════════════════════════ */}
                {activeTab === 'privacy' && (
                  <Section title={t('tabs.privacy')} icon={<ShieldCheck size={16} />}>
                    <div className="space-y-4">
                      <div className="flex items-center justify-between gap-5 rounded-xl border border-[var(--border-default)] bg-[var(--bg-card)] p-4">
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <p className="text-sm font-medium text-[var(--text-primary)]">Optional analytics</p>
                            <span className={`rounded-md border px-2 py-0.5 text-[10px] font-semibold uppercase ${analyticsEnabled ? 'border-[var(--color-success-border)] bg-[var(--color-success-bg)] text-[var(--color-success)]' : 'border-[var(--border-default)] text-[var(--text-muted)]'}`}>
                              {analyticsEnabled ? 'Enabled' : 'Disabled'}
                            </span>
                          </div>
                          <p className="mt-1 text-xs leading-relaxed text-[var(--text-muted)]">
                            Allow PostHog product analytics and Sentry browser error diagnostics. Advertising and cross-site marketing trackers are not loaded.
                          </p>
                        </div>
                        <Toggle
                          checked={analyticsEnabled}
                          onChange={handleAnalyticsConsent}
                          label="Toggle optional analytics"
                          disabled={doNotTrack}
                        />
                      </div>

                      {doNotTrack && (
                        <div className="rounded-xl border border-[var(--color-info-border)] bg-[var(--color-info-bg)] p-4 text-xs leading-relaxed text-[var(--color-info)]">
                          Your browser sends Do Not Track, so optional analytics stays disabled. Change that browser preference before enabling analytics here.
                        </div>
                      )}

                      <p className="text-xs leading-relaxed text-[var(--text-muted)]">
                        Changes apply immediately to this browser. See the{' '}
                        <NextLink href="/cookies" className="font-medium text-[var(--color-accent)] hover:underline">
                          Cookie Policy
                        </NextLink>{' '}
                        for retention and provider details.
                      </p>
                    </div>
                  </Section>
                )}

                {/* ════════════════════════════════════════
                    BILLING TAB
                    ════════════════════════════════════════ */}
                {activeTab === 'billing' && (
                  <Section title={t('billing.sectionTitle')} icon={<CreditCard size={16} />}>
                    {profile && (
                      <>
                        {/* Current plan */}
                        <div className="rounded-xl bg-[var(--bg-card)] border border-[var(--border-default)] p-4 mb-5">
                          <div className="flex items-center justify-between mb-2">
                            <span className="text-xs font-medium text-[var(--text-muted)] uppercase tracking-wider">{t('billing.currentPlan')}</span>
                            <TierBadge tier={profile.tier} />
                          </div>
                          <p className="text-2xl font-bold text-[var(--text-primary)] capitalize" style={displayFont}>
                            {profile.tier === 'founding_member' ? 'Founding Member' : profile.tier === 'founders_annual' ? 'Founders Annual' : profile.tier}
                          </p>
                          <p className="text-sm text-[var(--text-muted)] mt-0.5">
                            {profile.tier === 'free' ? 'Free — 500 AI Credits/month' :
                             profile.tier === 'starter' ? '$6.99/mo — 3,000 AI Credits/month' :
                             profile.tier === 'pro' ? '$19.99/mo — 15,000 AI Credits/month, dedicated resources' :
                             profile.tier === 'business' ? '$49.99/mo — 40,000 AI Credits/month, always-on, priority support' :
                             profile.tier === 'founders_annual' ? '5 agents, 20,000 AI Credits/month, 365 days, no auto-renewal' :
                             profile.tier === 'founding_member' ? '$99 lifetime — 10 agents, 25,000 AI Credits/month, 4 CPU / 6 GB RAM, 40 GB workspace, always active' :
                             profile.tier}
                          </p>
                        </div>

                        {/* AI Credits */}
                        <div className="rounded-xl bg-[var(--bg-card)] border border-[var(--border-default)] p-4 mb-5">
                          <span className="text-xs font-medium text-[var(--text-muted)] uppercase tracking-wider block mb-1">AI Credits</span>
                          <p className="text-2xl font-bold text-[var(--color-success)]" style={displayFont}>{profile.aiCreditsBalance.toLocaleString()}</p>
                          <p className="text-xs text-[var(--text-muted)] mt-0.5">Used for hosted LLM calls and web search</p>
                        </div>

                        <Link
                          href="/dashboard/billing"
                          className="inline-flex items-center gap-2 text-sm font-medium px-5 py-2.5 rounded-xl btn-cta cursor-pointer"
                        >
                          {t('billing.manageBilling')}
                          <ArrowRight size={14} />
                        </Link>
                      </>
                    )}
                  </Section>
                )}

                {/* ════════════════════════════════════════
                    DANGER ZONE TAB
                    ════════════════════════════════════════ */}
                {activeTab === 'danger' && (
                  <div className="card glass-noise p-6" style={{ borderColor: 'var(--color-destructive-border)' }}>
                    <div className="flex items-center gap-2.5 mb-5">
                      <div className="w-8 h-8 rounded-lg bg-[var(--color-destructive-bg)] flex items-center justify-center">
                        <AlertTriangle size={16} className="text-[var(--color-destructive)]" />
                      </div>
                      <h2 className="text-lg font-semibold text-[var(--color-destructive)]" style={displayFont}>{t('danger.sectionTitle')}</h2>
                    </div>

                    <div className="space-y-4">
                      {/* ── Export Data (GDPR) ──────────────────────────── */}
                      <div className="rounded-xl border border-[var(--border-default)] bg-[var(--bg-card)] p-4">
                        <h3 className="text-sm font-semibold text-[var(--text-primary)] mb-1">{t('danger.exportTitle')}</h3>
                        <p className="text-sm text-[var(--text-secondary)] leading-relaxed mb-4">
                          {t('danger.exportDesc')}
                        </p>
                        <button
                          disabled={exporting}
                          onClick={async () => {
                            setExporting(true);
                            try {
                              const blob = await api.exportData();
                              const url = URL.createObjectURL(blob);
                              const a = document.createElement('a');
                              a.href = url;
                              a.download = `hatcher-data-export.json`;
                              document.body.appendChild(a);
                              a.click();
                              a.remove();
                              URL.revokeObjectURL(url);
                              toast('success', 'Data export downloaded successfully');
                            } catch {
                              toast('error', 'Failed to export data. Please try again.');
                            } finally {
                              setExporting(false);
                            }
                          }}
                          className="flex items-center gap-2 text-sm font-semibold px-5 py-2.5 rounded-xl transition-all duration-200 bg-[var(--color-accent-bg)] text-[var(--color-accent)] border border-[var(--color-accent-border)] hover:opacity-85 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
                        >
                          {exporting ? (
                            <><span className="w-4 h-4 border-2 border-[var(--color-accent)] border-t-transparent rounded-full animate-spin" /> Exporting...</>
                          ) : (
                            <><Download size={14} /> {t('danger.exportBtn')}</>
                          )}
                        </button>
                      </div>

                      {/* ── Delete Account ──────────────────────────────── */}
                      <div className="rounded-xl border border-[var(--color-destructive-border)] bg-[var(--color-destructive-bg)] p-4">
                        <h3 className="text-sm font-semibold text-[var(--text-primary)] mb-1">{t('danger.deleteTitle')}</h3>
                        <p className="text-sm text-[var(--text-secondary)] leading-relaxed mb-4">
                          {t('danger.deleteDesc')}
                        </p>
                        <button
                          disabled={deleting}
                          onClick={() => setShowDeleteConfirm(true)}
                          className="flex items-center gap-2 text-sm font-semibold px-5 py-2.5 rounded-xl transition-all duration-200 bg-[var(--color-destructive-bg)] text-[var(--color-destructive)] border border-[var(--color-destructive-border)] hover:opacity-85 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
                        >
                          <Trash2 size={14} />
                          {deleting ? t('danger.deleting') : t('danger.deleteBtn')}
                        </button>
                      </div>
                    </div>
                  </div>
                )}

              </motion.div>
            </AnimatePresence>
          </div>
        </div>
      </div>

      {/* ── Delete Account Dialog ──────────────────────────────── */}
      <AnimatePresence>
        {showDeleteConfirm && (
          <motion.div
            className="fixed inset-0 z-50 flex items-center justify-center p-4"
            initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
            transition={{ duration: 0.15 }}
          >
            <motion.div className="absolute inset-0 bg-black/60 backdrop-blur-sm"
              onClick={deleting ? undefined : () => { setShowDeleteConfirm(false); setDeletePassword(''); }}
              initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
            />
            <motion.div
              className="relative w-full max-w-md rounded-2xl border p-6"
              style={{ background: 'var(--bg-elevated)', borderColor: 'var(--color-destructive-border)', boxShadow: '0 16px 64px rgba(0,0,0,0.4)' }}
              initial={{ opacity: 0, scale: 0.95, y: 8 }} animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 8 }} transition={{ duration: 0.2 }}
              role="alertdialog" aria-modal="true"
            >
              <div className="w-12 h-12 rounded-xl bg-[var(--color-destructive-bg)] border border-[var(--color-destructive-border)] flex items-center justify-center mb-4">
                <AlertTriangle size={24} className="text-[var(--color-destructive)]" />
              </div>
              <h2 className="text-lg font-semibold text-[var(--text-primary)] mb-2">{t('danger.dialogTitle')}</h2>
              <p className="text-sm text-[var(--text-secondary)] leading-relaxed mb-5">
                {t('danger.dialogDesc', { emphasis: t('danger.dialogEmphasis') })}
              </p>
              <div className="mb-5">
                <label className="block text-xs font-medium text-[var(--text-muted)] uppercase tracking-wider mb-1.5">
                  {t('danger.confirmPassword')}
                </label>
                <div className="relative">
                  <input
                    type={showDeletePassword ? 'text' : 'password'}
                    value={deletePassword}
                    onChange={e => setDeletePassword(e.target.value)}
                    onKeyDown={e => { if (e.key === 'Enter' && !deleting) handleDeleteAccount(); }}
                    placeholder="Your current password"
                    disabled={deleting}
                    className="w-full bg-[var(--bg-card)] border border-[var(--border-default)] rounded-xl px-3 py-2.5 pr-10 text-sm text-[var(--text-primary)] placeholder-[var(--text-muted)] focus:outline-none focus:border-[var(--color-destructive-border)] disabled:opacity-50"
                    autoFocus
                  />
                  <button type="button" onClick={() => setShowDeletePassword(v => !v)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-[var(--text-muted)] hover:text-[var(--text-primary)] transition-colors"
                    tabIndex={-1}
                  >
                    {showDeletePassword ? <EyeOff size={14} /> : <Eye size={14} />}
                  </button>
                </div>
              </div>
              <div className="flex items-center gap-3 justify-end">
                <button
                  onClick={() => { setShowDeleteConfirm(false); setDeletePassword(''); }}
                  disabled={deleting}
                  className="px-4 py-2.5 text-sm font-medium rounded-xl text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-card)] transition-all disabled:opacity-40"
                >
                  {tc('cancel')}
                </button>
                <button
                  onClick={handleDeleteAccount}
                  disabled={deleting || !deletePassword}
                  className="flex items-center gap-2 px-5 py-2.5 text-sm font-semibold rounded-xl bg-[var(--color-destructive)] text-[var(--bg-base)] transition-all hover:opacity-90 disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {deleting ? (
                    <><span className="w-4 h-4 border-2 border-[var(--bg-base)] border-t-transparent rounded-full animate-spin" /> Deleting...</>
                  ) : (
                    <><Trash2 size={14} /> {t('danger.deleteBtn')}</>
                  )}
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </motion.div>
  );
}
