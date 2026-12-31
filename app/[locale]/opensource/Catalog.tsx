'use client';
import { useEffect, useState } from 'react';
import { ArrowUpRight, ArrowRightLeft, Blocks, Brain, Check, Copy, Download, GitFork, Orbit, Star, Terminal } from 'lucide-react';
import s from './catalog.module.css';

import { Community, useSnapshot } from './Community';

const github='https://github.com/HatcherLabs';
const chaosDemo='https://hatcher.host/opensource/chaos';
const projects=[
  {id:'hatcher-relay',name:'Hatcher Relay',icon:ArrowRightLeft,tag:'Agent handoffs',headline:'Pick up where another agent left off.',
   body:'Select messages, check the summary and move the work to another coding agent. Prepare everything locally. Only the text you choose goes into the handoff.',
   action:'Get offline HTML',link:'/releases/latest/download/Hatcher-Relay.html',
   command:'node relay.mjs preview examples/claude.jsonl --to codex --smart',
   tip:'After cloning hatcher-relay, run this example with Node 22 or newer.'},
  {id:'agent-skills',name:'Agent Skills',icon:Blocks,tag:'15 portable skills',headline:'Give your agent a repeatable task.',
   body:'Recover a lost workflow, map a new codebase or draft a changelog. Each skill includes a small Node.js helper and instructions for Codex and Claude Code.',
   action:'Browse skills',link:'/tree/main/skills',
   command:'npx skills add HatcherLabs/agent-skills --skill check-commit-status --agent codex claude-code --copy',
   tip:'Run the installer from a trusted project directory.'},
  {id:'hatcher-ci',name:'Hatcher CI',icon:Terminal,tag:'Linux and Docker',headline:'Run the checks on your own machine.',
   body:'Watch a public branch, run each new revision offline in Docker and optionally publish the result on GitHub. A Linux timer handles the next check.',
   action:'Installation guide',link:'#try-it',
   command:'sudo bash install.sh HatcherLabs agent-skills hatcher-relay',
   tip:'Review the installer in a clone of hatcher-ci on a dedicated Linux worker with Docker and systemd.'},
  {id:'HatchAI',name:'HatchAI',icon:Brain,tag:'Local memory',headline:'Decide what your assistant remembers.',
   body:'Keep preferences between sessions, approve project rules and review draft actions before they run. Try the offline CLI or the Windows desktop app.',
   action:'Desktop guide',link:'/blob/main/docs/desktop.md',
   command:'npm run demo:memory',
   tip:'Clone HatchAI and run this in the repository with Node 24.12 or newer. No model key required.'},
  {id:'hatcher-chaos',name:'Hatcher Chaos',icon:Orbit,tag:'Fault simulation',headline:'What if a tool works but the reply gets lost?',
   body:'Simulate up to 2,000 agents in your browser. Drop tool replies, inject rate limits and replay the incident to see which retries caused duplicate actions. The Blood engine runs locally via WebAssembly.',
   action:'Run the simulator',demo:chaosDemo,
   command:'bash scripts/engine.sh && ./dist/chaos 1 1000',
   tip:'Clone hatcher-chaos on Linux or WSL with Blood 0.0.28, Clang and wasm-ld. Run the same timeout scenario with and without safeguards.'},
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
  ['fix-failing-tests','A failing test run','Inspect the failure and rerun the smallest affected suite.'],
  ['merge-conflict-helper','Two edits to one file','Review both sides before resolving the conflict.'],
  ['oss-contributor','Your first patch','Check the contribution guide and run the project tests.'],
  ['pr-inbox','An open pull request','Review comments and checks before following up.'],
  ['pr-reviewer','A proposed change','Compare the diff with the requested behavior.'],
];

function TimeoutExample() {
  const [protectedRetry,setProtectedRetry]=useState(false);
  return <>
    <p>A customer gets a welcome email. The reply never reaches the agent, so it retries once.</p>
    <label className={s.line}>
      <input type="checkbox" checked={protectedRetry} onChange={e=>setProtectedRetry(e.target.checked)}/>
      Have the tool remember the task ID (idempotency)
    </label>
    <output>{protectedRetry ? '2 calls · 1 email delivered · 1 duplicate prevented' : '2 calls · 2 emails delivered · 1 duplicate'}</output>
    <a href="https://github.com/HatcherLabs/hatcher-chaos/releases/latest/download/Hatcher-Chaos.html">Download offline HTML <Download size={16}/></a>
  </>;
}

function Demo({index}:{index:number}) {
  const [remember,setRemember]=useState(true);
  const [approved,setApproved]=useState(false);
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
    </> : index===2 ? <>
      <label className={s.label}>Simulate a branch check<select value={scenario} onChange={e=>setScenario(Number(e.target.value))}>
        <option value="0">New commit</option><option value="1">Same commit</option><option value="2">Test failure</option></select></label>
      <p>main · isolated Linux worker</p>
      <output>{['Fetch revision → offline tests → PASS\nPublish success if enabled.','SKIP · this revision already passed.\nNo test container needed.','FAIL · command exited with code 1.\nRetry at the next poll.'][scenario]}</output>
    </> : projects[index].id==='hatcher-chaos' ? <TimeoutExample/> : <>
      <p>What should carry over to the next session?</p>
      <label className={s.line}><input type="checkbox" checked={remember} onChange={e=>setRemember(e.target.checked)}/>Remember my preference for Romanian</label>
      <label className={s.line}><input type="checkbox" checked={approved} onChange={e=>setApproved(e.target.checked)}/>Approve the project rule to run tests before a release</label>
      <output>{'Next session\nLanguage · '+(remember?'Romanian':'No saved preference')+'\nProject rule · '+(approved?'Run tests before release':'Waiting for approval')}</output>
    </>}
  </section>;
}

export default function Catalog() {
  const [index,setIndex]=useState(0);
  const [copy,setCopy]=useState('');
  const project=projects[index];
  const repo=github+'/'+project.id;
  const snapshot=useSnapshot();
  const metric=snapshot?.projects[project.id];
  useEffect(()=>{
    function selectProject(){
      const i=projects.findIndex(p=>p.id===window.location.hash.slice(1));
      if(i>=0){setIndex(i);setCopy('');}
    }
    selectProject();
    window.addEventListener('hashchange',selectProject);
    return ()=>window.removeEventListener('hashchange',selectProject);
  },[]);
  return <article className={s.wrap}>
    <header className={s.hero}>
      <div><p className={s.kicker}>Hatcher Labs / Open source</p>
      <h1>Tools for working<br/>with coding agents.</h1>
      <p>Switch agents, save context and simulate failures. Explore five open-source projects with interactive examples.</p>
      <div className={s.links}><a href={chaosDemo}>Try Hatcher Chaos <ArrowUpRight size={17}/></a><a href="#contribute">Find a first issue ↓</a><a href="https://hatcher.host/opensource/ci/">CI dashboard <ArrowUpRight size={17}/></a></div></div>
      <div className={s.art} aria-hidden="true"/>
    </header>
    <div className={s.tabs} aria-label="Choose a project" role="group">
      {projects.map(({name,icon:Icon,tag},i)=><button type="button" key={name} aria-pressed={i===index} onClick={()=>{setIndex(i);setCopy('');window.history.replaceState(null,'','#'+projects[i].id);}}>
        <Icon size={20}/><span>{name}<small>{tag}</small></span></button>)}
    </div>
    <div className={s.detail}>
      <section>
        <div className={s.metrics}>
          <a href={repo}>{project.id}<ArrowUpRight size={14}/></a>
          <span>{index===3?'Apache-2.0':'MIT'}</span>
          {metric&&<><span><Star size={15}/>{metric.stars} stars</span><span><GitFork size={15}/>{metric.forks} forks</span><span>{metric.contributors} contributor{metric.contributors===1?'':'s'}</span></>}
        </div>
        <h2>{project.headline}</h2><p>{project.body}</p>
        <div className={s.actions}><a href={project.demo ?? (repo+project.link)}>{index===0?<Download size={17}/>:<ArrowUpRight size={17}/>}{project.action}</a>
        <a href={repo}><Star size={16}/>Star on GitHub</a>
        <a href={repo+'/blob/main/CONTRIBUTING.md'}>Contribute <ArrowUpRight size={16}/></a>
        {index!==3&&<a href={repo+'/releases/latest'}>Latest release <ArrowUpRight size={16}/></a>}</div>
      </section>
      <Demo index={index} key={index}/>
    </div>
    <section className={s.setup}><h3>Try {project.name}</h3><p>{project.tip}</p>
      <div><code>{project.command}</code><button onClick={async()=>{try{await navigator.clipboard.writeText(project.command);setCopy('Copied');}catch{setCopy('Select text to copy');}}}>
        {copy==='Copied'?<Check size={16}/>:<Copy size={16}/>}{copy||'Copy'}</button></div>
    </section>
    <Community snapshot={snapshot} />
    <div className={s.end}><span>Have a reproducible example? Keep private logs out of public issues.</span><a href={repo+'/issues'}>View {project.name} issues <ArrowUpRight size={16}/></a></div>
  </article>;
}
