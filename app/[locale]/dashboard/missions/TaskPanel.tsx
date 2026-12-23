'use client';

import { visiblePoll } from '@/lib/visible-poll';
import { useCallback, useEffect, useState } from 'react';
import { useLocale, useTranslations } from 'next-intl';
import {
  Activity,
  AlertTriangle,
  Bot,
  Check,
  CheckCircle2,
  ChevronRight,
  CircleDashed,
  Clock3,
  Coins,
  ExternalLink,
  FileText,
  Gauge,
  ListChecks,
  Loader2,
  Paperclip,
  Play,
  Plus,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
  Square,
  X,
  XCircle,
} from 'lucide-react';
import {invalidateApprovalBadge} from '@/lib/approval-badge';
import { useAuth } from '@/lib/auth-context';
import { readHandoff } from '@/lib/chat-workspace';
import { api } from '@/lib/api';
import type { Agent, MissionTask, MissionTaskStatus } from '@/lib/api';
import {

  canApproveMissionTask,
  canCancelMissionTask,
  canResumeMissionTask,
  canStartMissionTask,
  missionOutputText,
  missionTaskEvidence,
  missionTaskProgress,
  normalizeMissionTask,
  normalizeMissionTaskList,
  safeMissionArtifactUrl,
} from '@/lib/mission-control';
import { useToast } from '@/components/ui/ToastProvider';

import styles from './missions.module.css';

interface CreateTaskForm {
  agentId: string;
  title: string;
  prompt: string;
  budgetCredits: string;
  requiresApproval: boolean;
}

type MissionActionResponse = Promise<
  | { success: true; data: { task: MissionTask } }
  | { success: false; error: string; code?: string }
>;

const EMPTY_FORM: CreateTaskForm = {
  agentId: '',
  title: '',
  prompt: '',
  budgetCredits: '',
  requiresApproval: false,
};

function formatDate(value: string | null | undefined, locale: string) {
  if (!value) return '-';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '-';
  return new Intl.DateTimeFormat(locale, {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date);
}

function compactNumber(value: number, locale: string): string {
  return new Intl.NumberFormat(locale, { maximumFractionDigits: 2 }).format(value);
}

function TaskStatus({ status, label }: { status: MissionTaskStatus; label: string }) {
  const Icon = status === 'completed'
    ? CheckCircle2
    : status === 'failed' || status === 'rejected'
      ? XCircle
      : status === 'running'
        ? Activity
        : status === 'pending_approval' || status === 'pending_review'
          ? ShieldCheck
          : status === 'cancelled'
            ? Square
            : CircleDashed;

  return (
    <span className={styles.status} data-status={status}>
      <Icon size={12} aria-hidden />
      {label}
    </span>
  );
}

function CreateTaskDialog({
  agents,
  form,
  saving,
  onChange,
  onClose,
  onSubmit,
}: {
  agents: Agent[];
  form: CreateTaskForm;
  saving: boolean;
  onChange: (next: CreateTaskForm) => void;
  onClose: () => void;
  onSubmit: (event: React.FormEvent<HTMLFormElement>) => void;
}) {
  const t = useTranslations('missionControl');

  useEffect(() => {
    function closeOnEscape(event: KeyboardEvent) {
      if (event.key === 'Escape' && !saving) onClose();
    }
    document.addEventListener('keydown', closeOnEscape);
    return () => document.removeEventListener('keydown', closeOnEscape);
  }, [onClose, saving]);

  return (
    <div className={styles.modalLayer} role="presentation" onMouseDown={(event) => {
      if (event.target === event.currentTarget && !saving) onClose();
    }}>
      <section className={styles.modal} role="dialog" aria-modal="true" aria-labelledby="new-task-title">
        <header className={styles.modalHeader}>
          <div>
            <span className={styles.eyebrow}>{t('create.eyebrow')}</span>
            <h2 id="new-task-title">{t('create.title')}</h2>
            <p>{t('create.subtitle')}</p>
          </div>
          <button
            type="button"
            className={styles.iconButton}
            onClick={onClose}
            disabled={saving}
            aria-label={t('create.close')}
            title={t('create.close')}
          >
            <X size={18} aria-hidden />
          </button>
        </header>

        <form className={styles.form} onSubmit={onSubmit}>
          <label className={styles.field}>
            <span>{t('create.agent')}</span>
            <select
              value={form.agentId}
              onChange={(event) => onChange({ ...form, agentId: event.target.value })}
              required
              autoFocus
            >
              <option value="">{t('create.agentPlaceholder')}</option>
              {agents.map((agent) => (
                <option key={agent.id} value={agent.id}>
                  {agent.name} - {agent.framework}
                </option>
              ))}
            </select>
          </label>

          <label className={styles.field}>
            <span>{t('create.taskTitle')}</span>
            <input
              value={form.title}
              onChange={(event) => onChange({ ...form, title: event.target.value })}
              placeholder={t('create.titlePlaceholder')}
              maxLength={160}
              required
            />
          </label>

          <label className={styles.field}>
            <span>{t('create.objective')}</span>
            <textarea
              value={form.prompt}
              onChange={(event) => onChange({ ...form, prompt: event.target.value })}
              placeholder={t('create.objectivePlaceholder')}
              rows={7}
              required
            />
            <small>{t('create.objectiveHint')}</small>
          </label>

          <label className={styles.field}>
            <span>{t('create.budget')}</span>
            <div className={styles.inputWithIcon}>
              <Coins size={15} aria-hidden />
              <input
                value={form.budgetCredits}
                onChange={(event) => onChange({ ...form, budgetCredits: event.target.value })}
                type="number"
                min="1"
                step="1"
                inputMode="numeric"
                placeholder={t('create.budgetPlaceholder')}
              />
            </div>
            <small>{t('create.budgetHint')}</small>
          </label>

          <label className={styles.approvalToggle}>
            <input
              type="checkbox"
              checked={form.requiresApproval}
              onChange={(event) => onChange({ ...form, requiresApproval: event.target.checked })}
            />
            <span className={styles.toggleTrack} aria-hidden><span /></span>
            <span>
              <strong>{t('create.approval')}</strong>
              <small>{t('create.approvalHint')}</small>
            </span>
          </label>

          <footer className={styles.modalFooter}>
            <button type="button" className={styles.secondaryButton} onClick={onClose} disabled={saving}>
              {t('actions.close')}
            </button>
            <button type="submit" className={styles.primaryButton} disabled={saving || agents.length === 0}>
              {saving ? <Loader2 size={15} className={styles.spin} aria-hidden /> : <Plus size={15} aria-hidden />}
              {saving ? t('create.creating') : t('create.submit')}
            </button>
          </footer>
        </form>
      </section>
    </div>
  );
}

function TaskDetail({
  task,
  locale,
  actionKey,
  onAction,
}: {
  task: MissionTask;
  locale: string;
  actionKey: string | null;
  onAction: (key: string, run: () => MissionActionResponse) => void;
}) {
  const t = useTranslations('missionControl');
  const progress = missionTaskProgress(task);
  const evidence = missionTaskEvidence(task);
  const output = missionOutputText(task.latestRun?.output);
  const runningAction = actionKey?.startsWith(`${task.id}:`) ?? false;
  const evidenceText = (key: string, fallback: string): string => (
    t.has(`evidence.${key}`) ? t(`evidence.${key}`) : fallback
  );

  return (
    <article className={styles.detail} aria-labelledby={`task-title-${task.id}`}>
      <header className={styles.detailHeader}>
        <div className={styles.detailTitleBlock}>
          <div className={styles.detailMetaTop}>
            <TaskStatus status={task.status} label={t(`status.${task.status}`)} />
            <span>{task.agent?.name ?? t('unknownAgent')}</span>
            <span>{t('attempt', { count: task.latestRun?.attempt ?? 0 })}</span>
          </div>
          <h2 id={`task-title-${task.id}`}>{task.title}</h2>
          {task.description ? <p>{task.description}</p> : null}
        </div>

        <div className={styles.actions} aria-label={t('actions.label')}>
          {canApproveMissionTask(task) ? (
            <>
              <button
                type="button"
                className={styles.primaryButton}
                disabled={runningAction}
                onClick={() => onAction('approve', () => api.approveMissionTask(task.agentId, task.id))}
              >
                <Check size={15} aria-hidden /> {task.status==='pending_review'?'Accept result':t('actions.approve')}
              </button>
              <button
                type="button"
                className={styles.dangerButton}
                disabled={runningAction}
                onClick={() => onAction('reject', () => api.rejectMissionTask(task.agentId, task.id))}
              >
                <X size={15} aria-hidden /> {t('actions.reject')}
              </button>
            </>
          ) : null}
          {canStartMissionTask(task) ? (
            <button
              type="button"
              className={styles.primaryButton}
              disabled={runningAction}
              onClick={() => onAction('start', () => api.startMissionTask(task.agentId, task.id))}
            >
              <Play size={15} aria-hidden /> {t('actions.start')}
            </button>
          ) : null}
          {canCancelMissionTask(task) && task.latestRun ? (
            <button
              type="button"
              className={styles.dangerButton}
              disabled={runningAction}
              onClick={() => onAction(
                'cancel',
                () => api.cancelMissionTaskRun(task.agentId, task.id, task.latestRun!.id),
              )}
            >
              <Square size={14} aria-hidden /> {t('actions.cancel')}
            </button>
          ) : null}
          {canResumeMissionTask(task) ? (
            <button
              type="button"
              className={styles.primaryButton}
              disabled={runningAction}
              title={t('actions.resumeHint')}
              onClick={() => onAction('resume', () => api.resumeMissionTask(task.agentId, task.id))}
            >
              <RotateCcw size={15} aria-hidden /> {t('actions.resume')}
            </button>
          ) : null}
          {runningAction ? <Loader2 size={16} className={styles.spin} aria-label={t('actions.working')} /> : null}
        </div>
      </header>

      <dl className={styles.facts}>
        <div><dt>{t('facts.created')}</dt><dd>{formatDate(task.createdAt, locale)}</dd></div>
        <div><dt>{t('facts.updated')}</dt><dd>{formatDate(task.updatedAt, locale)}</dd></div>
        <div><dt>{t('facts.budget')}</dt><dd>{task.budget.aiCredits === null ? t('noTarget') : compactNumber(task.budget.aiCredits, locale)}</dd></div>
        <div><dt>{t('facts.cost')}</dt><dd>{task.cost.aiCredits === null ? t('notMeasured') : compactNumber(task.cost.aiCredits, locale)}</dd></div>
        <div>
          <dt>{t('facts.approval')}</dt>
          <dd>{task.requiresApproval ? t('required') : t('notRequired')}</dd>
        </div>
        <div><dt>{t('facts.source')}</dt><dd>{task.source}</dd></div>
      </dl>

      <section className={styles.detailSection}>
        <div className={styles.sectionHeading}>
          <FileText size={15} aria-hidden />
          <h3>{t('sections.objective')}</h3>
        </div>
        <p className={styles.objective}>{task.prompt}</p>
      </section>

      <section className={styles.detailSection}>
        <div className={styles.sectionHeading}>
          <Gauge size={15} aria-hidden />
          <h3>{t.has('sections.evidence') ? t('sections.evidence') : 'Execution evidence'}</h3>
          <span>{evidenceText(task.cost.status, task.cost.status.replace('_', ' '))}</span>
        </div>
        <div className={styles.evidenceMetrics}>
          <div>
            <span>{evidenceText('budgetUsed', 'AI Credit budget used')}</span>
            <strong>
              {evidence.budget.limit === null
                ? evidenceText('noBudget', 'No hard limit')
                : `${compactNumber(evidence.budget.spent, locale)} / ${compactNumber(evidence.budget.limit, locale)}`}
            </strong>
          </div>
          <div>
            <span>{evidenceText('remaining', 'Credits remaining')}</span>
            <strong>{evidence.budget.remaining === null ? '-' : compactNumber(evidence.budget.remaining, locale)}</strong>
          </div>
          <div>
            <span>{evidenceText('tokens', 'Tokens')}</span>
            <strong>{compactNumber((task.latestRun?.inputTokens ?? 0) + (task.latestRun?.outputTokens ?? 0), locale)}</strong>
            <small>
              {t.has('evidence.inputOutput')
                ? t('evidence.inputOutput', {
                    input: compactNumber(task.latestRun?.inputTokens ?? 0, locale),
                    output: compactNumber(task.latestRun?.outputTokens ?? 0, locale),
                  })
                : `${compactNumber(task.latestRun?.inputTokens ?? 0, locale)} input / ${compactNumber(task.latestRun?.outputTokens ?? 0, locale)} output`}
            </small>
          </div>
          <div>
            <span>{evidenceText('providerCost', 'Provider cost')}</span>
            <strong>${(task.latestRun?.providerCostUsd ?? 0).toFixed(6)}</strong>
          </div>
        </div>
        {evidence.budget.percent !== null ? (
          <div className={styles.budgetEvidence} data-reached={evidence.budget.reached || undefined}>
            <div>
              <span>{evidence.budget.reached
                ? evidenceText('budgetReached', 'Budget reached - paid execution stopped')
                : evidenceText('withinBudget', 'Within budget')}</span>
              <strong>{Math.round(evidence.budget.percent)}%</strong>
            </div>
            <div
              className={styles.budgetTrack}
              role="progressbar"
              aria-label={evidenceText('budgetUsed', 'AI Credit budget used')}
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={Math.round(evidence.budget.percent)}
            >
              <span style={{ width: `${evidence.budget.percent}%` }} />
            </div>
          </div>
        ) : null}
        <div className={styles.acceptanceEvidence} data-status={evidence.acceptance.status}>
          <div>
            <ShieldCheck size={15} aria-hidden />
            <strong>{evidenceText('acceptance', 'Acceptance checks')}</strong>
            <span>{evidenceText(evidence.acceptance.status, evidence.acceptance.status.replace('_', ' '))}</span>
          </div>
          {evidence.acceptance.results.length > 0 ? (
            <ul>
              {evidence.acceptance.results.map((result, index) => (
                <li key={`${result.type}-${index}`} data-status={result.status}>
                  {result.status === 'passed' ? <CheckCircle2 size={14} aria-hidden /> : result.status === 'failed' ? <XCircle size={14} aria-hidden /> : <Clock3 size={14} aria-hidden />}
                  <span>{result.message}</span>
                </li>
              ))}
            </ul>
          ) : null}
        </div>
      </section>

      <section className={styles.detailSection}>
        <div className={styles.sectionHeading}>
          <Activity size={15} aria-hidden />
          <h3>{t('sections.latestRun')}</h3>
          {task.latestRun ? <span>{t(`runStatus.${task.latestRun.status}`)}</span> : null}
        </div>
        {task.latestRun ? (
          <div className={styles.runBody}>
            <div className={styles.progressRow}>
              <div className={styles.progressTrack} role="progressbar" aria-label={t('progress')} aria-valuemin={0} aria-valuemax={100} aria-valuenow={progress.value ?? undefined}>
                <span
                  className={progress.value === null && task.status === 'running' ? styles.progressIndeterminate : ''}
                  style={progress.value === null ? undefined : { width: `${progress.value}%` }}
                />
              </div>
              <strong>{progress.value === null ? t('progressUnknown') : `${Math.round(progress.value)}%`}</strong>
            </div>
            {progress.message ? <p className={styles.progressMessage}>{progress.message}</p> : null}
            <div className={styles.runTimes}>
              <span><Clock3 size={13} aria-hidden /> {t('facts.started')}: {formatDate(task.latestRun.startedAt ?? task.latestRun.createdAt, locale)}</span>
              {task.latestRun.finishedAt ? <span>{t('facts.finished')}: {formatDate(task.latestRun.finishedAt, locale)}</span> : null}
            </div>
            {task.latestRun.error ? (
              <div className={styles.errorOutput}><AlertTriangle size={15} aria-hidden /><span>{task.latestRun.error}</span></div>
            ) : null}
            {output ? <pre className={styles.output}>{output}</pre> : (
              <p className={styles.muted}>{task.latestRun.error ? t('noOutput') : t('waitingForOutput')}</p>
            )}
          </div>
        ) : <p className={styles.muted}>{t('noRuns')}</p>}
      </section>

      <section className={styles.detailSection}>
        <div className={styles.sectionHeading}>
          <ShieldCheck size={15} aria-hidden />
          <h3>{t('sections.approvals')}</h3>
          <span>{task.approvals.length}</span>
        </div>
        {task.approvals.length > 0 ? (
          <div className={styles.timeline}>
            {task.approvals.map((approval) => (
              <div className={styles.timelineRow} key={approval.id}>
                <span className={styles.timelineIcon} data-status={approval.status}>
                  {approval.status === 'approved' ? <Check size={13} aria-hidden /> : approval.status === 'rejected' ? <X size={13} aria-hidden /> : <Clock3 size={13} aria-hidden />}
                </span>
                <div>
                  <strong>{t(`approvalStatus.${approval.status}`)}</strong>
                  <span>{formatDate(approval.decidedAt ?? approval.requestedAt, locale)}</span>
                  {approval.note ? <p>{approval.note}</p> : null}
                </div>
              </div>
            ))}
          </div>
        ) : <p className={styles.muted}>{t('noApprovals')}</p>}
      </section>

      <section className={styles.detailSection}>
        <div className={styles.sectionHeading}>
          <Paperclip size={15} aria-hidden />
          <h3>{t('sections.artifacts')}</h3>
          <span>{task.artifacts.length}</span>
        </div>
        {task.artifacts.length > 0 ? (
          <div className={styles.artifacts}>
            {task.artifacts.map((artifact) => {
              const artifactBody = missionOutputText(artifact.content);
              const artifactUrl = safeMissionArtifactUrl(artifact.url);
              return (
                <div className={styles.artifactRow} key={artifact.id}>
                  <FileText size={16} aria-hidden />
                  <div>
                    <strong>{artifact.name}</strong>
                    <span>{artifact.mediaType ?? artifact.kind} - {formatDate(artifact.createdAt, locale)}</span>
                    {!artifactUrl && artifactBody ? <code>{artifactBody.slice(0, 180)}</code> : null}
                  </div>
                  {artifactUrl ? (
                    <a href={artifactUrl} target="_blank" rel="noopener noreferrer" aria-label={t('openArtifact', { name: artifact.name })} title={t('openArtifact', { name: artifact.name })}>
                      <ExternalLink size={15} aria-hidden />
                    </a>
                  ) : artifact.path || artifact.url ? <code className={styles.artifactPath}>{artifact.path ?? artifact.url}</code> : null}
                </div>
              );
            })}
          </div>
        ) : <p className={styles.muted}>{t('noArtifacts')}</p>}
      </section>
    </article>
  );
}


export default function TaskPanel({scope,view,initialTask,create=false}:{scope?:string;view:'current'|'older'|'decisions'|'active';initialTask?:string;create?:boolean}) {
  const t = useTranslations('missionControl');
  const locale = useLocale();
  const { user } = useAuth();
  const { toast } = useToast();
  const [agents, setAgents] = useState<Agent[]>([]);
  const [tasks, setTasks] = useState<MissionTask[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [actionKey, setActionKey] = useState<string | null>(null);
  const [createOpen, setCreateOpen] = useState(create);
  const [creating, setCreating] = useState(false);
  const [form, setForm] = useState<CreateTaskForm>(EMPTY_FORM);
  useEffect(() => {
    const url = new URL(window.location.href); const id = url.searchParams.get('handoff');
    if (!id || !user) return;
    const draft = readHandoff(user.id, id, 'mission');
    if (draft) { setForm(current => ({ ...current, title: draft.title.slice(0, 120), prompt: draft.text, requiresApproval: true })); setCreateOpen(true); url.searchParams.delete('handoff'); window.history.replaceState(null, '', url.pathname + url.search); }
  }, [user]);

 const [selectedTask,setSelectedTask]=useState<MissionTask|null>(null);
 const [selection,select]=useState(scope && initialTask?{agentId:scope,id:initialTask}:null);
 const [cursors,setCursors]=useState<string[]>([]);
 const [next,setNext]=useState<string|null>(null);
 useEffect(()=>{
   if(!createOpen)return;
   let live=true;
   api.getMyAgents().then(r=>{
     if(!live)return;
     if(!r.success){setError(r.error);setCreateOpen(false);return}
     setAgents(r.data);
     setForm(old=>({...old,agentId:old.agentId||r.data.find(a=>a.id===scope)?.id||r.data[0]?.id||''}));
   });
   return ()=>{live=false};
 },[createOpen,scope]);
 useEffect(()=>{
   if(actionKey)return;
   let live=true;const stop=visiblePoll(async()=>{
     if(!live)return;
     if(selection){
       const result=await api.getMissionTask(selection.agentId,selection.id);
       if(!live)return;
       if(result.success)setSelectedTask(normalizeMissionTask(result.data.task));
       setError(result.success?null:result.error);
     }else{
       const result=await api.getMissionTasks({view,agentId:scope,limit:20,cursor:cursors.at(-1)});
       if(!live)return;
       if(result.success){
         const model=normalizeMissionTaskList(result.data);
         setTasks(model.tasks);setNext(model.nextCursor);
       }
       setError(result.success?null:result.error);
     }
     setLoading(false);
   },8000,true);
   return ()=>{live=false;stop()};
 },[selection,scope,view,cursors,actionKey]);
  const handleAction = useCallback(async (key: string, run: () => MissionActionResponse) => {
    if (!selectedTask) return;
    const scopedKey = `${selectedTask.id}:${key}`;
    setActionKey(scopedKey);
    const result = await run();
    setActionKey(null);
    if (!result.success) {
      toast.error(result.error);
      return;
    }

    setSelectedTask(normalizeMissionTask(result.data.task));
    invalidateApprovalBadge();
    toast.success(t(`messages.${key}`));
 },[selectedTask,t,toast]);
  const handleCreate = useCallback(async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const budget = form.budgetCredits.trim() ? Number(form.budgetCredits) : undefined;
    if (!form.agentId || !form.title.trim() || !form.prompt.trim()) {
      toast.error(t('create.requiredError'));
      return;
    }
    if (budget !== undefined && (!Number.isFinite(budget) || budget <= 0)) {
      toast.error(t('create.budgetError'));
      return;
    }
    setCreating(true);
    const result = await api.createMissionTask(form.agentId, {
      title: form.title.trim(),
      prompt: form.prompt.trim(),
      requiresApproval: form.requiresApproval,
      budgetAiCredits: budget,
      source: 'manual',
    });
    setCreating(false);
    if (!result.success) {
      toast.error(result.error);
      return;
    }
    const task = normalizeMissionTask(result.data.task);

    setSelectedTask(task);select({id:task.id,agentId:task.agentId});
    invalidateApprovalBadge();setCreateOpen(false);setForm({...EMPTY_FORM,agentId:form.agentId});
 },[form,t,toast]);
 return <div className={styles.compact}>
 {error && <p role="alert">{error}</p>}
 {selection ? <>
 <button className={styles.secondaryButton} disabled={!!actionKey} onClick={()=>{setSelectedTask(null);select(null);setLoading(true)}}>← Back</button>
 {selectedTask && <TaskDetail task={selectedTask} locale={locale} actionKey={actionKey} onAction={handleAction}/>}
 </> : <>
 {view==='current' && <button className={styles.primaryButton} onClick={()=>setCreateOpen(true)}><Plus size={14}/>New task</button>}
 {view==='older' && <p>Routine drafts older than seven days. These have not started.</p>}
 {!loading && !tasks.length && !error && <p>{view==='decisions'?'No tasks awaiting review':'No tasks here yet'}</p>}
 {tasks.map(task=><button className={styles.inboxRow} key={task.id} onClick={()=>{setLoading(true);select({agentId:task.agentId,id:task.id})}}>
 <strong>{task.title}</strong>
 <TaskStatus status={task.status} label={t(`status.${task.status}`)}/>
 <small>{task.agent?.name} · {formatDate(task.updatedAt,locale)} {task.cost.aiCredits!==null && ' · '+compactNumber(task.cost.aiCredits,locale)+' credits'}</small>
 </button>)}
 {!!cursors.length && <button className={styles.secondaryButton} onClick={()=>setCursors(c=>c.slice(0,-1))}>Previous</button>}
 {next && <button className={styles.secondaryButton} onClick={()=>setCursors(c=>[...c,next])}>Next</button>}
 </>}
 {loading && <Loader2 size={16}/>}
 {createOpen && <CreateTaskDialog agents={agents} form={form} saving={creating} onChange={setForm} onClose={()=>setCreateOpen(false)} onSubmit={handleCreate}/>}
 </div>
}
