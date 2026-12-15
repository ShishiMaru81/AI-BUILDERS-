'use client';

import {useState} from 'react';
import {useQuery} from '@tanstack/react-query';
import {Leaf,Plus,Sprout,MapPin} from 'lucide-react';
import {request} from '@/lib/api';
import {digits,preview,type Size} from '@/lib/farm-size';
import type {Farm,Plot} from '@/lib/types';
import {useDoctorCapabilities} from './doctor-studio';
import {FarmCreateForm} from './location-picker';
import {AreaInput,SizeDialog,SizeText,type SavedPlot} from './plot-size';

type Props={farms:Farm[];plots:Plot[];locale:'en'|'bn';perform:(fn:()=>Promise<unknown>,message?:string)=>Promise<void>};
function PlotForm({farms,plots,locale,perform,edit,done}:{edit?:Plot;done:(result?:SavedPlot)=>void}&Props){
 const t=(en:string,bn:string)=>locale==='bn'?bn:en;
 const {data:capabilities}=useDoctorCapabilities();
 const [crop,setCrop]=useState(edit?.crop||'tomato');
 const [selected,setSelected]=useState(edit?.farm_id||'');
 const [name,setName]=useState(edit?.name||'');
 const [area,setArea]=useState(edit?.area_acres||'1');
 const [stage,setStage]=useState(edit?.stage||'Vegetative');
 const [busy,setBusy]=useState(false);
 const stages:Record<string,string>={Seedling:'চারা',Vegetative:'বৃদ্ধি',Flowering:'ফুল',Fruiting:'ফল',Harvest:'ফসল সংগ্রহ'};
 const valid=!!preview(plots,area,edit?.id)&&!!name.trim()&&!!farms.length;
 return <form onSubmit={async e=>{
    e.preventDefault();if(!valid||busy)return;
    setBusy(true);
    try{await perform(async()=>{
      const result=await request<SavedPlot>(edit?'/plots/'+edit.id:'/plots',{method:edit?'PATCH':'POST',
        body:JSON.stringify({farm_id:selected||farms[0]?.id,name:name.trim(),area_acres:digits(area.trim()),stage,crop})});
      setName('');setArea('1');done(result);
    },t('Plot saved','জমি সংরক্ষিত হয়েছে'))}finally{setBusy(false)}
 }}>
  <label>{t('Farm','খামার')}<select value={selected||farms[0]?.id||''} onChange={e=>setSelected(e.target.value)}>
    {farms.map(f=><option key={f.id} value={f.id}>{f.name}</option>)}</select></label>
  <label>{t('Crop','ফসল')}<select aria-label={t('New plot crop','জমির ফসল')} value={crop} disabled={!capabilities} onChange={e=>setCrop(e.target.value)}>
    {capabilities?.crops.map(c=><option key={c.id} value={c.id}>{c.name_en} · {c.name_bn}</option>)}</select></label>
  <label>{t('Plot name','জমির নাম')}<input required maxLength={100} value={name} onChange={e=>setName(e.target.value)}/></label>
  <div className="form-grid">
    <AreaInput locale={locale} plots={plots} value={area} setValue={setArea} replace={edit?.id}/>
    <label>{t('Crop stage','ফসলের পর্যায়')}<select value={stage} onChange={e=>setStage(e.target.value)}>
      {Object.keys(stages).map(s=><option key={s} value={s}>{t(s,stages[s])}</option>)}</select></label>
  </div>
  <div className="row wrap">
    <button className="btn primary" disabled={!valid||busy}><Plus size={17}/>{edit?t('Save plot','জমি সংরক্ষণ'):t('Add plot','জমি যোগ করুন')}</button>
    {edit&&<button type="button" className="btn secondary" onClick={()=>done()}>{t('Cancel','বাতিল')}</button>}
  </div>
 </form>;
}

export function Farms(props:Props){
 const {farms,plots,locale,perform}=props;
 const t=(en:string,bn:string)=>locale==='bn'?bn:en;
 const [editing,setEditing]=useState('');
 const [result,setResult]=useState<SavedPlot>();
 const summary=useQuery({queryKey:['farmer-size'],queryFn:()=>request<Size>('/farmer-size')});
 function done(saved?:SavedPlot){setEditing('');setResult(saved)}
 return <>
  <section className="panel row between wrap" aria-live="polite"><h2>{t('Farmer size','কৃষকের শ্রেণি')}</h2>
    {summary.data?<SizeText size={summary.data} locale={locale}/>:summary.isError?
      <button className="text-link" onClick={()=>void summary.refetch()}>{t('Could not load total. Retry','মোট পাওয়া যায়নি। আবার চেষ্টা করুন')}</button>:t('Loading…','লোড হচ্ছে…')}
  </section>
  <div className="two-grid">{farms.map(f=><section className="panel" key={f.id}>
    <div className="row between"><span className="icon-box"><Sprout size={24}/></span>
      <span className="badge green">{f.location_consent?t('Coordinates consented','স্থানাঙ্ক অনুমোদিত'):t('No weather pin','আবহাওয়ার পিন নেই')}</span>
    </div>
    <h2>{f.name}</h2><p><MapPin size={15}/> {f.district} {f.country&&' · '+f.country}</p>
    {editing===f.id?<FarmCreateForm farm={f} perform={perform} onDone={()=>done()} locale={locale}/>:
      <button className="text-link" onClick={()=>setEditing(f.id)}>{t('Edit farm','খামার সম্পাদনা')}</button>}
    {plots.filter(p=>p.farm_id===f.id).map(p=>editing===p.id?
      <PlotForm {...props} key={p.id} edit={p} done={done}/>:<div className="plot-row wrap" key={p.id}>
        <Leaf size={18}/><div><strong>{p.name}</strong><small>{p.crop} · {p.area_acres} {t('acres','একর')} · {p.stage}</small></div>
        <button className="text-link" onClick={()=>setEditing(p.id)}>{t('Edit plot','জমি সম্পাদনা')}</button>
        <button className="text-link" onClick={()=>{
          if(window.confirm(p.name+' · '+t('Delete this plot and its linked records? This cannot be undone.','জমি ও এর রেকর্ড মুছবেন? ফিরিয়ে আনা যাবে না।')))
            void perform(()=>request('/plots/'+p.id,{method:'DELETE'}),t('Plot deleted','জমি মুছে ফেলা হয়েছে'));
        }}>{t('Delete plot','জমি মুছুন')}</button>
      </div>)}
  </section>)}</div>
  <div className="two-grid"><section className="panel"><h2>{t('Create a farm','খামার তৈরি করুন')}</h2>
    <FarmCreateForm perform={perform} locale={locale}/></section>
    <section className="panel"><h2>{t('Add a crop plot','ফসলের জমি যোগ করুন')}</h2><PlotForm {...props} done={done}/></section>
  </div>
  {result&&<SizeDialog result={result} locale={locale} close={()=>setResult(undefined)}/>}
 </>;
}
