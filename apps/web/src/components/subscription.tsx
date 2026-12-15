'use client';

import {useState} from 'react';
import {useQuery,useQueryClient} from '@tanstack/react-query';
import {Check,Clock3,Sprout,ShoppingBasket,ShieldCheck} from 'lucide-react';
import {request} from '@/lib/api';
import {FeatureDialog} from './feature-dialog';

type Plan={id:'trial'|'standard'|'premium';en:string;bn:string;benefits:[string,string][];price_bdt:number|null};
type Status={plans:Plan[];trial:'available'|'active'|'expired';preferred_plan:string|null;trial_end:string|null};

export function Subscription({locale,role,userId}:{locale:'bn'|'en';role:string;userId:string}){
  const t=(en:string,bn:string)=>locale==='bn'?bn:en;
  const client=useQueryClient();
  const key=['subscription',userId];
  const query=useQuery({queryKey:key,queryFn:()=>request<Status>('/subscription'),refetchInterval:60000});
  const [choice,setChoice]=useState<Plan>();
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState('');
  const [notice,setNotice]=useState('');
  const status=query.data;
  const price=(plan:Plan)=>plan.id==='trial'?t('Free','বিনামূল্যে'):plan.price_bdt?
    '৳'+plan.price_bdt.toLocaleString(locale==='bn'?'bn-BD':'en-BD')+t(' / month',' / মাস'):t('Pricing coming soon','মূল্য শীঘ্রই জানানো হবে');
  if(!status)return <section className="panel" role="status">{query.isError?
    <button className="btn secondary" onClick={()=>void query.refetch()}>{t('Plans unavailable. Retry','প্ল্যান পাওয়া যায়নি। আবার চেষ্টা করুন')}</button>:t('Loading plans…','প্ল্যান লোড হচ্ছে…')}</section>;
  const trial=choice?.id==='trial';
  const preferred=status.plans.find(p=>p.id===status.preferred_plan);
  const date=status.trial_end&&new Intl.DateTimeFormat(locale==='bn'?'bn-BD':'en-BD',{
    dateStyle:'medium',timeStyle:'short',timeZone:'Asia/Dhaka'}).format(new Date(status.trial_end));
  const preview=t('Online payments are coming soon. No money will be charged.','অনলাইন পেমেন্ট শীঘ্রই আসছে। কোনো টাকা কাটা হবে না।');
  async function confirm(){
    if(!choice||busy)return;
    setBusy(true);setError('');
    try{
      const saved=await request<Status>('/subscription/'+(trial?'trial':'preference'),{
        method:trial?'POST':'PUT',body:JSON.stringify(trial?{confirm:true}:{plan:choice.id})});
      client.setQueryData(key,saved);
      setNotice(trial?t('Your 30-day trial has started.','আপনার ৩০ দিনের ট্রায়াল শুরু হয়েছে।'):
        t('Preference saved. Your current access is unchanged.','পছন্দ সংরক্ষিত। বর্তমান সুবিধা অপরিবর্তিত।'));
      setChoice(undefined);
    }catch{
      setError(t('Could not confirm. Check your current plan and try again.','নিশ্চিত করা যায়নি। বর্তমান প্ল্যান দেখে আবার চেষ্টা করুন।'));
      await query.refetch();
    }finally{setBusy(false)}
  }
  const states={available:t('Trial available','ট্রায়াল নেওয়া যাবে'),active:t('Trial active until','ট্রায়াল শেষ হবে'),expired:t('Trial expired on','ট্রায়াল শেষ হয়েছে')};
  return <div className="ag-plan-page">
    <section className="panel">
      <div className="row between wrap">
        <h1>{role==='farmer'?t('Farmer plans','কৃষকের প্ল্যান'):t('Customer plans','ক্রেতার প্ল্যান')}</h1>
        <span className="badge green">{states[status.trial]} {date} {date&&t('Dhaka','ঢাকা')}</span>
      </div>
      <p>{t('All current features remain available. Benefits below are proposed. No automatic renewal.',
        'বর্তমান সব সুবিধা চালু থাকবে। নিচের সুবিধাগুলো প্রস্তাবিত। স্বয়ংক্রিয় নবায়ন নেই।')}</p>
      <strong>{t('Preferred plan','পছন্দের প্ল্যান')} · {preferred?.[locale]??t('None selected','বাছাই করা হয়নি')}</strong>
      {notice&&<p className="notice" role="status">{notice}</p>}
    </section>
    <div className="ag-plans">
      {status.plans.map(plan=>{
        const free=plan.id==='trial';
        const Icon=free?Clock3:role==='farmer'?Sprout:ShoppingBasket;
        const selected=preferred?.id===plan.id;
        return <article className="panel" data-selected={selected||free&&status.trial==='active'} key={plan.id}>
          <span className="icon-box"><Icon size={22}/></span>
          <h2>{plan[locale]}</h2>
          <strong>{price(plan)}</strong>
          <p>{t('Proposed benefits','প্রস্তাবিত সুবিধা')}</p>
          <ul>{plan.benefits.map(pair=><li key={pair[0]}><Check size={18}/>{t(...pair)}</li>)}</ul>
          <button className={free?'btn primary':'btn secondary'} disabled={free&&status.trial!=='available'}
            onClick={()=>{setChoice(plan);setNotice('');setError('')}}>
            {free?(status.trial==='available'?t('Review free trial','ফ্রি ট্রায়াল দেখুন'):
              status.trial==='active'?t('Trial active','ট্রায়াল চলছে'):t('Trial expired','ট্রায়াল শেষ')):
              selected?t('Preferred · View summary','পছন্দের প্ল্যান · সারাংশ'):t('Review','দেখুন')+' '+plan[locale]}
          </button>
        </article>;
      })}
    </div>
    <p className="row"><ShieldCheck size={19}/>{preview}</p>
    {choice&&<FeatureDialog title={trial?t('Start your trial?','ট্রায়াল শুরু করবেন?'):t('Order summary','অর্ডারের সারাংশ')} onClose={()=>{if(!busy)setChoice(undefined)}}>
      <strong>{choice[locale]} · {price(choice)}</strong>
      {trial?<p>{t('Your one-time trial lasts 30 days from confirmation. It ends without a charge.',
        'একবারের ট্রায়াল নিশ্চিত করার পর ৩০ দিন চলবে। শেষে টাকা কাটা হবে না।')}</p>:<>
        <p>{t('Bangladesh payment preview','বাংলাদেশের পেমেন্ট প্রিভিউ')} · <strong>bKash · Visa/card</strong></p>
        <p>{t('Planned gateway','পরিকল্পিত গেটওয়ে')} · SSLCOMMERZ</p>
        <p>{preview}</p>
        <p>{t('Only your preference will be saved. Any active trial continues.','শুধু আপনার পছন্দ সংরক্ষিত হবে। চলমান ট্রায়াল বহাল থাকবে।')}</p>
      </>}
      {error&&<p role="alert">{error}</p>}
      <button className="btn primary" disabled={busy||trial&&status.trial!=='available'} onClick={()=>void confirm()}>
        {trial?t('Confirm and start trial','নিশ্চিত করে ট্রায়াল শুরু করুন'):t('Save preference','পছন্দ সংরক্ষণ করুন')}</button>
      <button className="btn secondary" disabled={busy} onClick={()=>setChoice(undefined)}>{t('Cancel','বাতিল')}</button>
    </FeatureDialog>}
  </div>;
}
