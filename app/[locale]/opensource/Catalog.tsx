'use client';
import { useState } from 'react';
import { ArrowUpRight, ArrowRightLeft, Blocks, Check, Copy, Download, GitFork, Star, Terminal } from 'lucide-react';
import s from './catalog.module.css';

const github='https://github.com/HatcherLabs';
const projects=[
  {id:'hatcher-relay',name:'Hatcher Relay',icon:ArrowRightLeft,tag:'Agent handoffs',headline:'Pick up where another agent left off.',
   body:'Select messages, check the summary and move the work to another coding agent. Prepare everything locally. Only the text you choose goes into the handoff.',
   action:'Get offline HTML',link:'/releases/latest/download/Hatcher-Relay.html',
   command:'node relay.mjs preview examples/claude.jsonl --to codex --smart',
   tip:'After cloning hatcher-relay, run this example with Node 22 or newer.'},
  {id:'agent-skills',name:'Agent Skills',icon:Blocks,tag:'10 portable skills',headline:'Give your agent a repeatable task.',
   body:'Recover a lost workflow, map a new codebase or draft a changelog. Each skill includes a small Node.js helper and instructions for Codex and Claude Code.',
   action:'Browse skills',link:'/tree/main/skills',
   command:'npx skills add HatcherLabs/agent-skills --skill check-commit-status --agent codex claude-code --copy',
   tip:'Run the installer from a trusted project directory.'},
  {id:'hatcher-ci',name:'Hatcher CI',icon:Terminal,tag:'Linux and Docker',headline:'Run the checks on your own machine.',
   body:'Watch a public branch, run each new revision offline in Docker and optionally publish the result on GitHub. A Linux timer handles the next check.',
   action:'Installation guide',link:'#try-it',
   command:'sudo bash install.sh HatcherLabs agent-skills hatcher-relay',
   tip:'Review the installer in a clone of hatcher-ci on a dedicated Linux worker with Docker and systemd.'},
];
const lines=['Keep the CSV headers on empty downloads.', 'Unit tests passed. The browser test failed.', 'Next, reproduce with an empty report.'];
const destinations=['Codex','Claude Code','Cursor','Gemini CLI','OpenCode'];
const skills=[
  ['check-commit-status','One green job, one red job','FAILURE · Windows failed, Linux passed'],
  ['context-compressor','A long chat about CSV export','[1] Keep headers. [8] Recheck empty reports.'],
  ['project-onboarding','An unfamiliar Node project','README.md · src/index.ts · tests/export.test.ts'],
  ['debug-session','Three failed attempts','Timeout × 3 · first seen on line 12'],
  ['release-readiness','A release with local edits','Blocked · uncommitted changes'],
  ['dependency-audit','An npm declaration changed','demo · ^2 declared · 1.0.0 locked'],
  ['generate-changelog','A fix between two commits','Fixed · Keep CSV headers on empty downloads'],
  ['recover-github-run','Two jobs have the same SHA','Ambiguous · check the original run ID'],
  ['save-task-state','A planned handoff','Review the draft before writing handoff.json'],
  ['resume-task','A branch changed during handoff','Workspace changed · review before continuing'],
];
type Metric={stars:number;forks:number}|null;

function Demo({index}:{index:number}) {
  const [picked,setPicked]=useState([true,true,true]);
  const [to,setTo]=useState('Codex');
  const [task,setTask]=useState(0);
  const [scenario,setScenario]=useState(0);
  return <section className={s.demo} aria-label="Interactive example">
    <div className={s.demoBar}><span className={s.dot}/> Interactive example <span>Sample data</span></div>
    {index===0 ? <>
      <div className={s.row}>Send to <select aria-label="Destination agent" value={to} onChange={e=>setTo(e.target.value)}>{destinations.map(a=><option key={a}>{a}</option>)}</select></div>
      {lines.map((line,i)=><label className={s.line} key={line}><input type="checkbox" checked={picked[i]} onChange={()=>setPicked(picked.map((v,k)=>k===i?!v:v))}/>{line}</label>)}
      <output>{picked.some(Boolean)?'For '+to+'\n'+lines.filter((_,i)=>picked[i]).join(' '):'Select a message to preview the handoff.'}</output>
    </> : index===1 ? <>
      <label className={s.label}>Choose a skill<select value={task} onChange={e=>setTask(Number(e.target.value))}>{skills.map(([name],i)=><option key={name} value={i}>{name}</option>)}</select></label>
      <p>{skills[task][1]}</p><output>{skills[task][2]}</output>
      <a href={github+'/agent-skills/tree/main/skills/'+skills[task][0]}>Read this skill <ArrowUpRight size={16}/></a>
    </> : <>
      <label className={s.label}>Simulate a branch check<select value={scenario} onChange={e=>setScenario(Number(e.target.value))}>
        <option value="0">New commit</option><option value="1">Same commit</option><option value="2">Test failure</option></select></label>
      <p>main · isolated Linux worker</p>
      <output>{['Fetch revision → offline tests → PASS\nPublish success if enabled.','SKIP · this revision already passed.\nNo test container needed.','FAIL · command exited with code 1.\nRetry at the next poll.'][scenario]}</output>
    </>}
  </section>;
}

export default function Catalog({metrics}:{metrics:Metric[]}) {
  const [index,setIndex]=useState(0);
  const [copy,setCopy]=useState('');
  const project=projects[index];
  const repo=github+'/'+project.id;
  const metric=metrics[index];
  return <article className={s.wrap}>
    <header className={s.hero}>
      <div><p className={s.kicker}>Hatcher Labs / Open source</p>
      <h1>Tools for working<br/>with coding agents.</h1>
      <p>Switch agents, save context and test changes on your own infrastructure. All three projects are MIT licensed.</p>
      <a href={github}>HatcherLabs on GitHub <ArrowUpRight size={17}/></a></div>
      <div className={s.art} aria-hidden="true"/>
    </header>
    <div className={s.tabs} aria-label="Choose a project" role="group">
      {projects.map(({name,icon:Icon,tag},i)=><button type="button" key={name} aria-pressed={i===index} onClick={()=>{setIndex(i);setCopy('');}}>
        <Icon size={20}/><span>{name}<small>{tag}</small></span></button>)}
    </div>
    <div className={s.detail}>
      <section>
        <div className={s.metrics}>
          <a href={repo}>{project.id}<ArrowUpRight size={14}/></a>
          {metric&&<><span><Star size={15}/>{metric.stars} stars</span><span><GitFork size={15}/>{metric.forks} forks</span></>}
        </div>
        <h2>{project.headline}</h2><p>{project.body}</p>
        <div className={s.actions}><a href={repo+project.link}>{index===0?<Download size={17}/>:<ArrowUpRight size={17}/>}{project.action}</a>
        <a href={repo+'/releases/latest'}>Latest release <ArrowUpRight size={16}/></a></div>
      </section>
      <Demo index={index} key={index}/>
    </div>
    <section className={s.setup}><h3>Try {project.name}</h3><p>{project.tip}</p>
      <div><code>{project.command}</code><button onClick={async()=>{try{await navigator.clipboard.writeText(project.command);setCopy('Copied');}catch{setCopy('Select text to copy');}}}>
        {copy==='Copied'?<Check size={16}/>:<Copy size={16}/>}{copy||'Copy'}</button></div>
    </section>
    <div className={s.end}><span>Have a reproducible example? Keep private logs out of public issues.</span><a href={repo+'/issues'}>View issues <ArrowUpRight size={16}/></a></div>
  </article>;
}
