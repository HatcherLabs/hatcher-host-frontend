import { useEffect, useState } from 'react';
import s from './catalog.module.css';

const repos = ['hatcher-relay', 'agent-skills', 'hatcher-ci', 'HatchAI', 'hatcher-chaos'];
const github = 'https://github.com/HatcherLabs/';
type Stats = { stars: number; forks: number; contributors: number };
type Issue = { repo: string; number: number; title: string; language: string; difficulty: string; quick: boolean; busy: boolean };
type Credit = { login: string; repo: string; number: number; avatar: number };
type Snapshot = { updated: string; projects: Record<string, Stats>; issues: Issue[]; credits: Credit[] };

function valid(data: Snapshot) {
  const count = (n: number) => Number.isSafeInteger(n) && n >= 0;
  return Number.isFinite(Date.parse(data.updated)) && repos.every(repo => {
    // Older community snapshots predate the Chaos launch.
    if (repo === 'hatcher-chaos' && !(repo in data.projects)) return true;
    const p = data.projects[repo];
    return p && count(p.stars) && count(p.forks) && count(p.contributors);
  }) && Array.isArray(data.issues) && data.issues.every(i => repos.includes(i.repo) &&
    count(i.number) && typeof i.title === 'string' && typeof i.language === 'string' &&
    typeof i.difficulty === 'string' && typeof i.busy === 'boolean' && typeof i.quick === 'boolean') &&
    Array.isArray(data.credits) && data.credits.every(c => repos.includes(c.repo) &&
      count(c.number) && count(c.avatar) && /^[a-z0-9-]{1,39}$/i.test(c.login));
}

export function useSnapshot() {
  const [snapshot, setSnapshot] = useState<Snapshot | null>();
  useEffect(() => {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 6500);
    let active = true;
    fetch('/opensource/community.json', { signal: controller.signal })
      .then(async response => {
        if (!response.ok) throw new Error('Snapshot unavailable');
        const data = await response.json();
        if (active) setSnapshot(valid(data) ? data : null);
      })
      .catch(() => { if (active) setSnapshot(null); })
      .finally(() => clearTimeout(timer));
    return () => { active = false; controller.abort(); clearTimeout(timer); };
  }, []);
  return snapshot;
}

export function Community({ snapshot }: { snapshot?: Snapshot | null }) {
  const [language, setLanguage] = useState('');
  const [difficulty, setDifficulty] = useState('');
  const [available, setAvailable] = useState(true);
  const issues = snapshot?.issues ?? [];
  const matches = issues.filter(i => (!language || language === i.language) &&
    (!difficulty || difficulty === i.difficulty) && (!available || !i.busy));
  const options = (key: 'language' | 'difficulty') =>
    Array.from(new Set(issues.map(i => i[key]))).sort().map(v => <option key={v}>{v}</option>);
  return <>
    <section className={s.community} id="contribute">
      <small>Community roadmap</small>
      <h2>Find a first issue</h2>
      <p>Pick a task and check the latest discussion on GitHub before you start. Time estimates cover the change after setup.</p>
      {snapshot ? <>
        <div className={s.filters}>
          <label>Language<select value={language} onChange={e => setLanguage(e.target.value)}>
            <option value="">All languages</option>{options('language')}</select></label>
          <label>Difficulty<select value={difficulty} onChange={e => setDifficulty(e.target.value)}>
            <option value="">All levels</option>{options('difficulty')}</select></label>
          <label><input type="checkbox" checked={available} onChange={e => setAvailable(e.target.checked)} /> Available only</label>
        </div>
        <div aria-live="polite">
          {matches.map(i => <a className={s.task} key={i.repo + i.number} href={github + i.repo + '/issues/' + i.number}>
            <span>{i.repo} #{i.number}</span><strong>{i.title}</strong>
            <span>{i.language} · {i.difficulty}{i.quick && ' · <30 min'}{i.busy && ' · In progress'} ↗</span>
          </a>)}
          {!matches.length && <p>No matches. Try a different filter or include tasks in progress.</p>}
        </div>
        <small>GitHub snapshot · {new Date(snapshot.updated).toISOString().slice(0, 16).replace('T', ' ')} UTC</small>
      </> : <p role="status">{snapshot === null ? 'The task list is unavailable. Check the project boards below.' : 'Loading tasks…'}</p>}
      <div className={s.links}>{repos.map(repo => <a key={repo} href={github + repo + '/issues'}>{repo} ↗</a>)}</div>
    </section>
    <section className={s.community} id="contributors">
      <small>Contributors</small>
      <h2>Who helped build these tools?</h2>
      <p>We credit community contributors here once their first pull request is merged.</p>
      <div className={s.links}>{snapshot?.credits.map(c =>
        <a key={c.login} href={github + c.repo + '/pull/' + c.number}>
          <span className={s.avatar} aria-hidden="true" style={{ backgroundImage: 'url(https://avatars.githubusercontent.com/u/' + c.avatar + '?s=64)' }} />
          @{c.login} · {c.repo} #{c.number}
        </a>)}</div>
      <a href="https://hatcher.host/opensource/contributions">See our contributions to other projects ↗</a>
    </section>
  </>;
}
