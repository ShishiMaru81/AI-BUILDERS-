'use client';

import Link from 'next/link';
import type {ReactNode} from 'react';
import {ArrowRight, ArrowUpRight, Bell, Camera, Droplet, History, Info, ListChecks, MapPin, NotebookPen, ShoppingBasket, Sprout} from 'lucide-react';
import type {Action, Farm, Plot} from '@/lib/types';
import {FarmToMarket} from './farm-to-market';
type Props = {
  locale: 'en' | 'bn';
  farm?: Farm;
  plot?: Plot;
  plotCrop?: string;
  actions: Action[];
  plotControl: ReactNode;
  weather: ReactNode;
  demo: boolean;
};

export function FarmHome({locale,farm,plot,plotCrop,actions,plotControl,weather,demo}:Props) {
  const t = (en:string,bn:string) => locale==='bn'?bn:en;
  const link = (path:string) => `/${locale}/${path}`;
  const pending = actions.filter(action=>action.status==='open').length;
  const location = farm?.location_name || farm?.district;
  const hasWeatherLocation = Boolean(farm?.location_consent && farm.latitude != null && farm.longitude != null);
  return <>
    <div className="farm-start">
      <section className="field-cover" aria-labelledby="field-cover-title">
        <div className="field-photo" aria-hidden="true"/>
        <div className="field-cover-content">
          <h1 id="field-cover-title">{t('My farm','আমার খামার')}</h1>
          {location && <div className="field-location"><MapPin size={16} aria-hidden/>{location}</div>}
          <p>{t('Check a tomato or potato photo to see what to look for next.','টমেটো বা আলুর ছবি দিয়ে জেনে নিন এরপর কী দেখবেন।')}</p>
          <Link href={link('agrodoctor')} className="btn field-cover-action">
            <Camera size={19} aria-hidden/>{t('Check a photo','ছবি পরীক্ষা করুন')}<ArrowUpRight size={18} aria-hidden/>
          </Link>
        </div>
        <div className="field-plot">{plotControl}</div>
        {demo && <div className="field-demo">
          <Info size={17} aria-hidden/>
          <span>{hasWeatherLocation ? t('Sample market prices','বাজারদরের নমুনা তথ্য')
            : t('Sample weather and prices','আবহাওয়া ও দামের নমুনা তথ্য')}</span>
          <Link href={link('transparency')}>{t('View sources','উৎস দেখুন')}<ArrowUpRight size={16} aria-hidden/></Link>
        </div>}
      </section>
      {weather}
      <section className="panel">
        <h2>{t('Your daily farm toolkit','প্রতিদিনের কৃষি সহায়তা')}</h2>
        <div className="row wrap">
          <button type="button" className="btn secondary" onClick={()=>window.dispatchEvent(new CustomEvent('agrosphere:open-farmer-chat',{detail:{plotId:plot?.id}}))}>{t('Ask AI by voice or text','কথা বলে বা লিখে AI-কে জিজ্ঞাসা করুন')}</button>
          <Link className="btn secondary" href={link('farm-tools#calendar')}>{t('Crop calendar and alerts','ফসল পঞ্জিকা ও সতর্কতা')}</Link>
          <Link className="btn secondary" href={link('farm-tools#season')}>{t('Season planner','মৌসুম পরিকল্পনা')}</Link>
          <Link className="btn secondary" href={link('farm-tools#report')}>{t('Farm performance report','খামারের প্রতিবেদন')}</Link>
          <Link className="btn secondary" href={link('farm-tools#soil')}>{t('Smart Soil Intelligence','স্মার্ট মাটির তথ্য')}</Link>
          <Link className="btn secondary" href={link('farm-tools#irrigation')}>{t('Water calculator','সেচের পানি হিসাব')}</Link>
          <Link className="btn secondary" href={link('farm-tools#ledger')}>{t('Profit planner','লাভের হিসাব')}</Link>
          <a className="btn secondary" href="/offline-farm.html">{t('Open offline notebook','অফলাইন খাতা খুলুন')}</a>
          <Link className="btn secondary" href={link('farm-tools#offline')}>{t('Refresh offline copy','অফলাইন কপি হালনাগাদ')}</Link>
        </div>
      </section>
      <section className="farm-shortcuts" aria-labelledby="farm-shortcuts-title">
        <h2 id="farm-shortcuts-title">{t('Farm tools','খামারের কাজ')}</h2>
        <div className="farm-shortcut-list">
          {plot&&['potato','tomato'].includes(plot.crop)&&<Link href={link('farm-tools#irrigation')}>
            <span className="task-symbol rain-symbol"><Droplet size={23} aria-hidden/></span>
            <span><strong>{t('Plan irrigation','সেচের পরিকল্পনা')}</strong><small>{t('Estimate how much water your plot needs','জমিতে কত পানি লাগতে পারে হিসাব করুন')}</small></span>
            <ArrowRight size={18} aria-hidden/>
          </Link>}
          <Link href={link('market')}>
            <span className="task-symbol market-symbol"><ShoppingBasket size={23} aria-hidden/></span>
            <span><strong>{t('Compare prices','দাম তুলনা করুন')}</strong><small>{t('See what you could earn after costs','খরচ বাদে কত পাবেন দেখুন')}</small></span>
            <ArrowRight size={18} aria-hidden/>
          </Link>
          <Link href={link('farm-tools')}>
            <span className="task-symbol record-symbol"><NotebookPen size={23} aria-hidden/></span>
            <span><strong>{t('Open records','খাতা খুলুন')}</strong><small>{t('Reminders, expenses and storage','রিমাইন্ডার, আয়-ব্যয় ও সংরক্ষণ')}</small></span>
            <ArrowRight size={18} aria-hidden/>
          </Link>
        </div>
      </section>
    </div>
    <div className="farm-follow">
      <section className="farm-summary">
        <h2><Sprout size={22} aria-hidden/>{t('Selected plot','নির্বাচিত জমি')}</h2>
        {plot ? <><strong>{plot.name}</strong>
          <p>{plotCrop}{farm&&' · '+farm.name}</p></> :
          <p>{t('Add a plot to save photos and keep farm records together.','ছবি ও খামারের হিসাব একসঙ্গে রাখতে জমি যোগ করুন।')}</p>}
        <Link href={link(farm?'farms/'+encodeURIComponent(farm.id):'farms')} className="farm-inline-link">{plot?t('Manage plots','জমির তথ্য দেখুন'):t('Set up a farm','খামার যোগ করুন')}<ArrowRight size={17} aria-hidden/></Link>
      </section>
      <section className="farm-summary">
        <h2><ListChecks size={22} aria-hidden/>{t('Follow up','পরের কাজ')}</h2>
        {pending>0?<p><Bell size={17} aria-hidden/> {new Intl.NumberFormat(locale==='bn'?'bn-BD':'en-BD').format(pending)} {t('open actions','টি কাজ বাকি')}</p>:
          <p>{t('Review saved crop checks and reminders.','আগের ফসল পরীক্ষা ও রিমাইন্ডার দেখুন।')}</p>}
        <div className="farm-follow-links">
          <Link href={link('action-center')} className="farm-inline-link">{t('View actions','করণীয় দেখুন')}<ArrowRight size={17} aria-hidden/></Link>
          <Link href={link('history')} className="farm-inline-link"><History size={17} aria-hidden/>{t('Open history','ইতিহাস দেখুন')}</Link>
        </div>
      </section>
    </div>
    <FarmToMarket locale={locale} crop={plot?.crop}/>
  </>;
}
