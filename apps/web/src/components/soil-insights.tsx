'use client';
import Link from 'next/link';
import {useQuery} from '@tanstack/react-query';
import {ApiError,formatTime,request} from '@/lib/api';
import type {Plot} from '@/lib/types';
import {number,type Locale} from './farm-tools-data';
import {SoilMeasurements} from './soil-measurements';

type Soil = {checked_at:string;location:string;weather:{status:string;time:string|null;model?:string;reason?:string;values:Record<string,number|null>};
  soilgrids:{status:string;depth_cm:string;resolution_m:number;values:Record<string,number|null>}};

export function SoilInsights({locale,plot,base,userId}:{locale:Locale;plot:Plot;base:string;userId:string}) {
  const t=(en:string,bn:string)=>locale==='bn'?bn:en;
  const q=useQuery({queryKey:['soil-insights',userId,plot.id],queryFn:({signal})=>request<Soil>(base+'/soil',{signal,cache:'no-store'}),
    staleTime:15*60*1000,retry:false,refetchOnWindowFocus:false});
  const val=(x:number|null|undefined,unit='')=>x==null?t('Unavailable','পাওয়া যায়নি'):number(x,locale,2)+unit;
  const location=q.error instanceof ApiError&&q.error.status===409;
  return <><section className="panel">
    <h2>{t('Smart Soil Intelligence','স্মার্ট মাটির তথ্য')}</h2>
    <p><strong>{plot.name}</strong> · {t('Location-based estimates, not a laboratory soil test.','অবস্থানভিত্তিক আনুমানিক তথ্য, পরীক্ষাগারের মাটি পরীক্ষা নয়।')}</p>
    <p>{t('Only the farm coordinates are sent to the data services when you open this tool.','এই সুবিধা খুললে তথ্য সেবায় শুধু খামারের অবস্থানের স্থানাঙ্ক পাঠানো হয়।')}</p>
    {q.isPending&&<p role="status">{t('Fetching soil data…','মাটির তথ্য আনা হচ্ছে…')}</p>}
    {q.isError&&<div role="alert"><p>{location?t('Save your farm location and consent first.','প্রথমে খামারের অবস্থান সংরক্ষণ ও সম্মতি দিন।'):t('Soil services could not be reached.','মাটির তথ্য সেবা পাওয়া যায়নি।')}</p>
      {location?<Link className="btn secondary" href={'/'+locale+'/farms/'+encodeURIComponent(plot.farm_id)+'#farm-location'}>{t('Set farm location','খামারের অবস্থান দিন')}</Link>:
        <button className="btn secondary" type="button" onClick={()=>void q.refetch()}>{t('Retry','আবার চেষ্টা করুন')}</button>}</div>}
    {q.data&&<><div className="row wrap between"><span>{q.data.location} · {t('Checked','যাচাই')} {formatTime(q.data.checked_at,locale)}</span>
      <button className="btn secondary" disabled={q.isFetching} onClick={()=>void q.refetch()}>{t('Refresh','হালনাগাদ')}</button></div>
      <h3>{t('Current modeled moisture & temperature','বর্তমান মডেলভিত্তিক আর্দ্রতা ও তাপমাত্রা')}</h3>
      <p><a href="https://open-meteo.com/en/docs" target="_blank" rel="noreferrer">Open-Meteo</a> · {t('Regional weather-model grid, not a sensor reading.','আবহাওয়া মডেলের গ্রিড, সেন্সরের মাপ নয়।')} {q.data.weather.model&&' · '+q.data.weather.model} {q.data.weather.time&&formatTime(q.data.weather.time,locale)}</p>
      <dl className="farm-tool-totals">{[['0–1','soil_moisture_0_to_1cm'],['1–3','soil_moisture_1_to_3cm'],['3–9','soil_moisture_3_to_9cm'],['9–27','soil_moisture_9_to_27cm']].map(([depth,key])=><div key={key}><dt>{depth} cm · {t('Volumetric water','পানির আয়তন')}</dt><dd>{val(q.data!.weather.values[key],'%')}</dd></div>)}<div><dt>{t('Surface soil temperature','মাটির উপরিভাগের তাপমাত্রা')}</dt><dd>{val(q.data.weather.values.soil_temperature_0cm,' °C')}</dd></div></dl>
      {q.data.weather.status==='unavailable'&&<p role="status">{q.data.weather.reason==='http_429'?t('Weather API rate limit reached. Try again later.','আবহাওয়া API-এর সীমা শেষ। পরে চেষ্টা করুন।'):t('No usable current weather-model data returned. SoilGrids and satellite results are independent.','বর্তমান আবহাওয়া মডেলের তথ্য পাওয়া যায়নি। মাটির মানচিত্র ও উপগ্রহের তথ্য আলাদা।')}</p>}
      <h3>{t('Mapped topsoil chemistry (0–5 cm)','মানচিত্রভিত্তিক উপরের মাটির রাসায়নিক তথ্য (০–৫ সেমি)')}</h3>
      <p><a href="https://soilgrids.org" target="_blank" rel="noreferrer">ISRIC SoilGrids</a> · {t('250 m source grid; historical modeled estimates, not live chemistry.','২৫০ মিটার উৎস গ্রিড; ঐতিহাসিক মডেলের অনুমান, সরাসরি রাসায়নিক পরীক্ষা নয়।')}</p>
      <dl className="farm-tool-totals"><div><dt>pH ({t('water','পানি')})</dt><dd>{val(q.data.soilgrids.values.phh2o)}</dd></div><div><dt>{t('Organic carbon','জৈব কার্বন')}</dt><dd>{val(q.data.soilgrids.values.soc,' g/kg')}</dd></div><div><dt>{t('Total nitrogen','মোট নাইট্রোজেন')}</dt><dd>{val(q.data.soilgrids.values.nitrogen,' g/kg')}</dd></div></dl>
      {q.data.soilgrids.status==='unavailable'&&<p role="status">{t('Mapped soil data unavailable; no sample or simulated values shown.','মানচিত্রের তথ্য পাওয়া যায়নি; কোনো কৃত্রিম মান দেখানো হচ্ছে না।')}</p>}
    </>}
    <h3>{t('What this cannot measure','যা এটি মাপতে পারে না')}</h3>
    <p>{t('Available nitrogen, phosphorus, potassium, salinity and exact plot pH require soil samples. Do not choose fertilizer or irrigation doses from these estimates alone.','সহজলভ্য নাইট্রোজেন, ফসফরাস, পটাশিয়াম, লবণাক্ততা ও জমির সঠিক পিএইচ জানতে মাটির নমুনা পরীক্ষা দরকার। শুধু এই অনুমান দেখে সার বা সেচের পরিমাণ ঠিক করবেন না।')}</p>
    <a href="https://srdi.gov.bd/" target="_blank" rel="noreferrer">{t('Soil Resource Development Institute (Bangladesh)','মৃত্তিকা সম্পদ উন্নয়ন ইনস্টিটিউট')}</a>
    <a className="btn secondary" href="#irrigation">{t('Calculate irrigation water','সেচের পানি হিসাব করুন')}</a>
  </section><SoilMeasurements locale={locale} plot={plot} base={base} userId={userId}/></>;
}
