'use client';

import {useState} from 'react';
import Link from 'next/link';
import {useQuery} from '@tanstack/react-query';
import {MessageCircle} from 'lucide-react';
import {request} from '@/lib/api';
import {day, number, type FarmToolData, type Locale, type Localize, type Write} from './farm-tools-data';

type District = {id:string; en:string; bn:string; band:string|null};
type Reports = {start:string; end:string; districts:District[]};
type Screening = {id:string; crop:'tomato'|'potato'; observed_on:string; label:string|null};

export function CommunityReports({data, base, locale, t, write, busy}: {
  data:FarmToolData; base:string; locale:Locale; t:Localize; write:Write; busy:boolean;
}) {
  const [crop,setCrop]=useState(data.calendar.crop==='potato'?'potato':'tomato');
  const [selected,setSelected]=useState(data.calendar.district || '');
  const [caseId,setCaseId]=useState('');
  const [consent,setConsent]=useState(false);
  const reports=useQuery({
    queryKey:['farm-community',crop],
    queryFn:({signal})=>request<Reports>('/farm-tools/community?crop='+crop,{signal}),
  });
  const shapes=useQuery({
    queryKey:['district-boundaries'],
    queryFn:async({signal})=>{
      const result=await fetch('/bangladesh-district-paths.json',{signal});
      if(!result.ok)throw new Error('District geometry unavailable');
      return await result.json() as Record<string,string>;
    },
    staleTime:Infinity,
  });
  const cases=useQuery({
    queryKey:['farm-share-cases',base],
    queryFn:({signal})=>request<Screening[]>(base+'/community/candidates',{signal}),
    enabled:data.sharing_allowed,
  });
  const list=reports.data?.districts || [];
  const district=list.find(item=>item.id===selected);
  const active=list.filter(item=>item.band);
  const eligible=cases.data??[];
  const cropName=crop==='potato'?t('Potato','আলু'):t('Tomato','টমেটো');
  const band=district?.band?.replace(/\d+/g,value=>number(value,locale));

  function askAboutDistrict(place:District){
    const draft=t(
      `What crop disease symptoms should I scout for on ${crop} in ${place.en} district, and what photos should I take if I see damage? Use Bangladesh agricultural sources for practical field checks.`,
      `${place.bn} জেলায় ${cropName} ফসলে রোগের কী লক্ষণ দেখব, আর ক্ষতি দেখলে কীভাবে ছবি তুলব? বাংলাদেশের কৃষি তথ্যসূত্র থেকে মাঠে কী কী পরীক্ষা করব বলুন।`,
    );
    window.dispatchEvent(new CustomEvent('agrosphere:open-farmer-chat',{detail:{plotId:null,draft}}));
  }

  return <>
    <section className="panel community-reports">
      <h2>{t('Community crop reports','এলাকার ফসলের প্রতিবেদন')}</h2>
      <p>{t('See where farmers have shared crop screenings and get ideas for what to check in your field.',
        'কোন জেলায় কৃষকেরা ফসল পরীক্ষা শেয়ার করেছেন দেখুন এবং নিজের জমিতে কী দেখবেন জেনে নিন।')}</p>
      <div className="form-grid">
        <label>{t('Crop','ফসল')}<select value={crop} onChange={e=>setCrop(e.target.value)}>
          <option value="tomato">{t('Tomato','টমেটো')}</option><option value="potato">{t('Potato','আলু')}</option>
        </select></label>
        <label>{t('District','জেলা')}<select value={selected} onChange={e=>setSelected(e.target.value)}>
          <option value="">{t('All districts','সব জেলা')}</option>
          {list.map(item=><option key={item.id} value={item.id}>{item[locale]}</option>)}
        </select></label>
      </div>
      {reports.isPending&&<p role="status">{t('Loading reports…','প্রতিবেদন লোড হচ্ছে…')}</p>}
      {reports.isError&&<p role="alert">{t('Reports are unavailable.','প্রতিবেদন পাওয়া যাচ্ছে না।')} <button className="text-link" onClick={()=>void reports.refetch()}>{t('Retry','আবার চেষ্টা করুন')}</button></p>}
      <div className="farm-tool-map">
        {reports.isSuccess&&<div className="farm-tool-district">
          <div aria-live="polite">
            <h3>{district?`${district[locale]} · ${cropName}`:t('Choose a district','জেলা বেছে নিন')}</h3>
            {district ? <>
              <small>{day(reports.data.start,locale)} – {day(reports.data.end,locale)}</small>
              {band ? <p>{t(`${band} farmers shared screenings in this period.`,
                `এই সময়ে ${band} জন কৃষক পরীক্ষা শেয়ার করেছেন।`)}</p>
                : <p>{t('No public reports to show for this crop and period. Counts appear when at least three farmers share screenings.',
                  'এই ফসল ও সময়ের জন্য প্রকাশিত প্রতিবেদন নেই। অন্তত তিনজন কৃষক পরীক্ষা শেয়ার করলে সংখ্যা দেখাবে।')}</p>}
            </> : <p>{active.length
              ? t('Choose a district below or on the map to see its reports and ask about field checks.',
                'প্রতিবেদন দেখতে ও মাঠে কী পরীক্ষা করবেন জানতে নিচের তালিকা বা মানচিত্র থেকে জেলা বেছে নিন।')
              : t('Choose a district to ask what to check in your field, even when community reports are sparse.',
                'এলাকার প্রতিবেদন কম থাকলেও জমিতে কী দেখবেন জানতে একটি জেলা বেছে নিন।')}</p>}
          </div>
          {district
            ? <button type="button" className="btn primary" aria-haspopup="dialog" onClick={()=>askAboutDistrict(district)}>
              <MessageCircle size={18} aria-hidden/>{t('Ask AI what to check','কী পরীক্ষা করবেন এআইকে জিজ্ঞেস করুন')}
            </button>
            : active.length>0&&<ul className="farm-tool-list">{active.map(item=><li key={item.id}><button type="button" className="text-link" onClick={()=>setSelected(item.id)}>{item[locale]} · {item.band}</button></li>)}</ul>}
        </div>}
        <div className="farm-tool-map-visual">
          {shapes.data&&reports.isSuccess&&<svg viewBox="0 0 420 365" role="img" aria-label={t('Bangladesh district map, with reported districts highlighted','বাংলাদেশের জেলা মানচিত্রে প্রতিবেদন থাকা জেলা চিহ্নিত')}>
            {list.map(item=><path key={item.id} d={shapes.data[item.id]} fillRule="evenodd"
              className={`${item.band?'reported':''} ${item.id===selected?'selected':''}`}
              onClick={()=>setSelected(item.id)}>
              <title>{item[locale]}{item.band?' · '+item.band:''}</title>
            </path>)}
          </svg>}
          {shapes.isError&&<p>{t('Map outline unavailable. Use the district list.','মানচিত্র পাওয়া যাচ্ছে না। জেলার তালিকা ব্যবহার করুন।')}</p>}
          {shapes.data&&<small>{t('Boundaries: BBS and OCHA ROAP via geoBoundaries, simplified for display.','সীমানা: বিবিএস ও ওসিএইচএ, geoBoundaries থেকে সরলীকৃত।')}{' '}
            <a href="https://www.geoboundaries.org/api/current/gbOpen/BGD/ADM2/" target="_blank" rel="noreferrer">{t('Source and license','উৎস ও লাইসেন্স')}</a>
          </small>}
        </div>
      </div>
    </section>
    <section className="panel">
      <h3>{t('Share a screening observation','পরীক্ষার পর্যবেক্ষণ শেয়ার করুন')}</h3>
      {data.sharing_allowed ? <>
        <form onSubmit={event=>{
          event.preventDefault();
          if(!consent||!eligible.some(item=>item.id===caseId))return;
          void write(base+'/community','POST',{case_id:caseId,consent:true}).then(ok=>{if(ok){setConsent(false);setCaseId('');}});
        }}>
          <label>{t('Saved screening','সংরক্ষিত পরীক্ষা')}
            <select value={caseId} onChange={e=>setCaseId(e.target.value)} required disabled={!eligible.length}>
              <option value="">{t('Choose a screening','পরীক্ষা বাছুন')}</option>
              {eligible.map(item=><option key={item.id} value={item.id}>
                {day(item.observed_on,locale)} · {item.crop==='potato'?t('Potato','আলু'):t('Tomato','টমেটো')} · {item.label || t('Screening','পরীক্ষা')}
              </option>)}
            </select>
          </label>
          <label className="checkbox-label"><input type="checkbox" checked={consent} onChange={e=>setConsent(e.target.checked)} required/>
            {t('Count my crop observation in an anonymous district total. My photos and farm details stay private.',
              'আমার ফসলের পর্যবেক্ষণ নাম ছাড়া জেলার মোট হিসাবে যোগ করুন। ছবি ও খামারের তথ্য ব্যক্তিগত থাকবে।')}</label>
          <button className="btn primary" disabled={busy||!consent||!eligible.some(item=>item.id===caseId)}>{t('Share observation','পর্যবেক্ষণ শেয়ার করুন')}</button>
        </form>
        {cases.isPending&&<p role="status">{t('Loading eligible screenings…','শেয়ার করা যাবে এমন পরীক্ষা লোড হচ্ছে…')}</p>}
        {cases.isError&&<p role="alert">{t('Could not load screenings.','পরীক্ষার তালিকা লোড হয়নি।')} <button className="text-link" onClick={()=>void cases.refetch()}>{t('Retry','আবার চেষ্টা করুন')}</button></p>}
        {cases.isSuccess&&!eligible.length&&<p>{t('Share a live potato or tomato screening saved in the last 28 days.',
          'গত ২৮ দিনে সংরক্ষিত আলু বা টমেটোর হালনাগাদ পরীক্ষা শেয়ার করুন।')}{' '}
          <Link href={`/${locale}/agrodoctor`}>{t('Open AgroDoctor','এগ্রোডক্টর খুলুন')}</Link></p>}
      </> : <p>{t('Sharing requires a non-demo account and a recognized Bangladesh district.','শেয়ার করতে নিবন্ধিত অ্যাকাউন্ট ও বাংলাদেশের পরিচিত জেলা লাগবে।')}</p>}
      {!!data.shared_case_ids.length&&<ul className="farm-tool-list">{data.shared_case_ids.map(id=><li key={id}>
        <Link href={`/${locale}/agrodoctor/${id}`}>{t('Open shared screening','শেয়ার করা পরীক্ষা খুলুন')} · {id.slice(0,6)}</Link>
        <button type="button" className="text-link" disabled={busy} onClick={()=>void write('/farm-tools/community/'+id,'DELETE')}>
          {t('Withdraw','শেয়ার প্রত্যাহার করুন')}
        </button>
      </li>)}</ul>}
    </section>
  </>;
}
