import { redirect } from '@/i18n/routing';

export default async function LegacyLink({params,searchParams}: {
  params: Promise<{locale:string}>;
  searchParams: Promise<Record<string,string|string[]|undefined>>;
}) {
  const {locale}=await params;
  const query=await searchParams;
  const qs=new URLSearchParams({inbox:'requests'});
  for(const key of ['agent','task','create','handoff']) {
    const value=query[key];
    if(typeof value==='string' && value) qs.set(key,value);
  }
  const agent=qs.get('agent');
  const path=agent && /^[a-zA-Z0-9_-]+$/.test(agent) ? '/dashboard/agent/'+agent+'?tab=chat&' : '/?';
  redirect({href:path+qs,locale});
}
