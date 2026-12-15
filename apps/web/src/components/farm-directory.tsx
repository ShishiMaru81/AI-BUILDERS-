'use client';

import {useQuery} from '@tanstack/react-query';
import {request} from '@/lib/api';
import type {Size} from '@/lib/farm-size';
import {SizeText} from './plot-size';

export function FarmerSize({locale}:{locale:'en'|'bn'}){
 const t=(en:string,bn:string)=>locale==='bn'?bn:en;
 const summary=useQuery({queryKey:['farmer-size'],queryFn:()=>request<Size>('/farmer-size')});
 return (
  <section className="panel row between wrap" aria-live="polite"><h2>{t('Farmer size','কৃষকের শ্রেণি')}</h2>
    {summary.data?<SizeText size={summary.data} locale={locale}/>:summary.isError?
      <button className="text-link" onClick={()=>void summary.refetch()}>{t('Could not load total. Retry','মোট পাওয়া যায়নি। আবার চেষ্টা করুন')}</button>:t('Loading…','লোড হচ্ছে…')}
  </section>
 );
}
