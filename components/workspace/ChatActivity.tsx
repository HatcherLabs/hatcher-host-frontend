'use client';
import {useAgentContext} from '@/components/agents/AgentContext';
import dynamic from 'next/dynamic';
import { useSearchParams } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { Info, ListChecks, Plus, X } from 'lucide-react';
import { api, type MissionTask } from '@/lib/api';
import { sharedInboxPoll } from '@/lib/inbox-poll';
import {useAuth} from '@/lib/auth-context';
import { normalizeMissionTaskList, missionTaskProgress } from '@/lib/mission-control';
import styles from './ChatActivity.module.css';

const Tasks=dynamic(()=>import('@/app/[locale]/dashboard/missions/TaskPanel'));
const Actions=dynamic(()=>import('@/app/[locale]/dashboard/approvals/ApprovalPanel'));
type Counts={pending:number;actions:number;decisions:number;archived:number;active:number;hermes:number};
const subscribe=sharedInboxPoll<Counts>(async scope=>{
 const r=await api.getInboxSummary(scope);
 return r.success?r.data:null;
});
function useCounts(scope?:string,enabled=true){
 const {user}=useAuth();
 const [counts,setCounts]=useState<Counts|null>(null);
 useEffect(()=>{
   setCounts(null);
   if(enabled&&user?.id)return subscribe(user.id,scope,setCounts);
 },[enabled,user?.id,scope]);
 return counts;
}
function open(tab?:string,scope?:string,task?:string,create?:boolean){
 const url=new URL(location.href);
 const q=url.searchParams;
 if(q.has('inbox'))for(const k of ['inbox','agent','task','create','handoff'])q.delete(k);
 if(tab)q.set('inbox',tab);
 if(scope)q.set('agent',scope);
 if(task)q.set('task',task);
 if(create)q.set('create','1');
 window.history.replaceState(null,'',url);
}
export function AgentActivity({agentId}:{agentId:string}){
 const counts=useCounts(agentId);
 const {agent,setTab,activeModelDisplay}=useAgentContext();
 const [expanded,setExpanded]=useState(false);
 const [task,setTask]=useState<MissionTask>();
 const lastIdle=useRef(0);
 useEffect(()=>{
   if(!counts)return;
   if(!counts.active&&!counts.decisions){
     if(Date.now()-lastIdle.current<60000)return;
     lastIdle.current=Date.now();
   }else lastIdle.current=0;
   let live=true;
   api.getMissionTasks({agentId,view:counts.decisions?'decisions':counts.active?'active':'current',limit:1}).then(r=>{
     if(live && r.success)setTask(normalizeMissionTaskList(r.data).tasks[0]);
   });
   return ()=>{live=false};
 },[counts,agentId]);
 const progress=task && missionTaskProgress(task).value;
 return <div className={styles.inline}>
 <div className={styles.strip}>
 <button onClick={()=>setExpanded(value=>!value)} aria-expanded={expanded} aria-label="Agent overview" title="Agent overview"><Info size={15}/></button>
 <button onClick={()=>open('tasks',agentId)}><ListChecks size={15}/> Tasks</button>
 <button aria-label="New task" onClick={()=>open('tasks',agentId,undefined,true)}><Plus size={16}/></button>
 {task && <button className={styles.latest} onClick={()=>open('tasks',agentId,task.id)}>
 <span>{task.title}</span> {task.status.replaceAll('_',' ')} {progress!=null && progress+'%'} {task.cost.aiCredits!=null && ' · '+task.cost.aiCredits+' cr'}
 </button>}
 {!!counts?.decisions && <button onClick={()=>open('decisions',agentId)}>Review ({counts.decisions})</button>}
 </div>
 {expanded && <div className={styles.overview}>
 <strong>{agent.name}</strong><span>{agent.framework} · {agent.status}</span><span>{activeModelDisplay.name}</span>
 <button type="button" onClick={()=>setTab('overview')}>Full overview →</button>
 </div>}
 {counts && counts.actions>counts.hermes && <div className={styles.cards}><Actions inline scope={agentId} refreshSignal={counts}/></div>}
 </div>;
}
export function ChatActivity(){
 const all=useCounts();
 const q=useSearchParams();
 const tab=q.get('inbox');
 return <>
 <button className={styles.trigger} title="Tasks and requests" aria-label={'Tasks and requests'+(all?' · '+all.pending+' pending':'')} onClick={()=>open(all?.actions?'requests':all?.decisions?'decisions':'tasks')}>
 <ListChecks size={20}/>{!!all?.pending && <b>{all.pending>99?'99+':all.pending}</b>}
 </button>
 {tab && <Inbox key={q.get('agent')} scope={q.get('agent')||undefined} tab={tab} all={all}/>}
 </>;
}
function Inbox({tab,scope,all}:{tab:string;scope?:string;all:Counts|null}){
 const q=useSearchParams();
 const ref=useRef<HTMLDialogElement>(null);
 useEffect(()=>{const dialog=ref.current!;dialog.showModal();return ()=>dialog.close()},[]);
 const scoped=useCounts(scope,!!scope);
 const counts=scope?scoped:all;
 const view=tab==='older'||tab==='decisions'||tab==='active'?tab:'current';
 const nav=(key:string,label:string,n?:number)=><button aria-pressed={tab===key} onClick={()=>open(key,scope)}>{label}{n?' ('+n+')':''}</button>;
 return <dialog ref={ref} aria-label="Tasks and requests" className={styles.panel} onCancel={()=>open()}>
 <header><strong>{scope?'Agent activity':'All agents'}</strong>
 {scope && <button onClick={()=>open(tab)}>All agents</button>}
 <button aria-label="Close" onClick={()=>open()}><X size={18}/></button></header>
 <nav>{nav('tasks','Tasks')}{nav('requests','Requests',counts?.actions)}{nav('decisions','Review',counts?.decisions)}{nav('permissions','Permissions & history')}</nav>
 <div key={tab} className={styles.body}>
 {tab==='requests'||tab==='permissions'?<Actions scope={scope} advanced={tab==='permissions'}/>:
 <>
 <div className={styles.filters}>
 {!!counts?.active && nav('active','In progress',counts.active)}
 {!!counts?.archived && nav('older','Older drafts',counts.archived)}
 </div>
 <Tasks view={view} scope={scope} initialTask={q.get('task')||undefined} create={q.get('create')==='1'}/>
 </>}
 </div>
 </dialog>;
}
