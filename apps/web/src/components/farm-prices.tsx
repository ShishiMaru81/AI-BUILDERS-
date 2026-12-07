'use client';

import {useState, type FormEvent} from 'react';
import Link from 'next/link';
import {useQuery,useQueryClient} from '@tanstack/react-query';
import {ArrowRight, ArrowUpRight, BellPlus, Upload} from 'lucide-react';
import {Bar, BarChart, ResponsiveContainer, Tooltip, XAxis, YAxis} from 'recharts';
import {request} from '@/lib/api';
import type {Meta, Plot, Price} from '@/lib/types';

type Locale = 'en' | 'bn';
type Kind = 'wholesale'|'retail'|'farm-gate';
type Item = {price_id?:string; market:string; saleable_kg:string; gross_bdt:string; net_bdt:string; meta:Meta};
type ImportResult = {imported:number; duplicates:number; errors:{row:number;message:string}[]};
const kinds: Record<Kind, [string,string]> = {
  wholesale:['Wholesale','পাইকারি'], retail:['Retail','খুচরা'], 'farm-gate':['Farm-gate','খামার থেকে'],
};

// The form accepts two decimal places. Keep intermediate products exact
// before rounding the final currency and display quantity to two places.
function estimateEnteredPrice(price:string, qty:string, loss:string, costs:string[]) {
  const hundredths=(value:string)=>BigInt(Math.round(Number(value)*100));
  const saleable=hundredths(qty)*(10000n-hundredths(loss));
  const gross=saleable*hundredths(price);
  const totalCost=costs.reduce((total,cost)=>total+hundredths(cost),0n);
  const format=(value:bigint, scale:bigint)=>{
    const absolute=value<0n?-value:value;
    const rounded=(absolute+scale/2n)/scale;
    return `${value<0n&&rounded!==0n?'-':''}${rounded/100n}.${String(rounded%100n).padStart(2,'0')}`;
  };
  return {
    saleable_kg:format(saleable,10000n),
    gross_bdt:format(gross,1000000n),
    net_bdt:format(gross-totalCost*1000000n,1000000n),
  };
}

function PriceSource({meta,locale}:{meta:Meta;locale:Locale}){
  const name=meta.source_name==='scenario_fixture'?(locale==='bn'?'অ্যাগ্রোস্ফিয়ারের নমুনা তথ্য':'AgroSphere sample data'):meta.source_name;
  return <div className="source">
    {meta.is_simulated&&<span className="badge amber">{locale==='bn'?'নমুনা':'Sample'}</span>}
    {meta.source_url&&/^https?:\/\//i.test(meta.source_url)?
      <a className="text-link" href={meta.source_url} target="_blank" rel="noreferrer">{name}<ArrowUpRight size={14} aria-hidden/></a>:
      <span>{name}</span>}
    {meta.freshness==='stale'&&<span className="badge amber">{locale==='bn'?'পুরোনো':'Older quote'}</span>}
  </div>;
}

export function FarmPrices({locale,plot,cropName,demo,farmer}:{
  locale:Locale; plot?:Plot; cropName?:string; demo:boolean; farmer:boolean;
}){
  const t=(en:string,bn:string)=>locale==='bn'?bn:en;
  const queries=useQueryClient();
  const [type,setType]=useState<Kind>('wholesale');
  const [qty,setQty]=useState(demo?'400':'');
  const [loss,setLoss]=useState('0');
  const [transport,setTransport]=useState('');
  const [handling,setHandling]=useState('');
  const [fees,setFees]=useState('');
  const [enteredPrice,setEnteredPrice]=useState('');
  const [busy,setBusy]=useState(false);
  const [feedback,setFeedback]=useState<{error:boolean;text:string}>();
  const [shown,setShown]=useState<{key:string;items:Item[];entered?:boolean}>();
  const [imported,setImported]=useState<ImportResult>();
  const [watched,setWatched]=useState<string[]>([]);
  const [showChart,setShowChart]=useState(false);
  const crop=plot?.crop||'tomato';
  const pricesQuery=useQuery({
    queryKey:['recorded-prices',crop,type],
    queryFn:({signal})=>request<Price[]>('/market/prices?'+new URLSearchParams({commodity:crop,price_type:type}),{signal}),
    staleTime:300000,
  });
  const prices=pricesQuery.isError?[]:(pricesQuery.data??[]);
  const priceIds=prices.map(price=>price.id).slice(0,50);
  const canEnterPrice=pricesQuery.isError||(pricesQuery.isSuccess&&!prices.length);
  const key=JSON.stringify([crop,type,priceIds,qty,loss,transport,handling,fees,canEnterPrice?enteredPrice:null]);
  const stale=shown&&shown.key!==key;
  const fmt=(amount:string)=>locale==='bn'?Number(amount).toLocaleString('bn-BD',{minimumFractionDigits:2,maximumFractionDigits:2}):amount;
  const cropLabel=cropName||t('Tomato','টমেটো');

  async function work(operation:()=>Promise<void>){
    if(busy)return;
    setBusy(true);
    setFeedback(undefined);
    try { await operation(); }
    catch(error){ setFeedback({error:true,text:(error as Error).message}); }
    finally{ setBusy(false); }
  }

  function compare(event:FormEvent<HTMLFormElement>){
    event.preventDefault();
    if(busy)return;
    if(canEnterPrice){
      const meta={mode:'MIXED',source_name:t('Price you entered','আপনার দেওয়া দর'),is_simulated:false};
      const item={market:t('Your price estimate','আপনার দেওয়া দর থেকে হিসাব'),meta,
        ...estimateEnteredPrice(enteredPrice,qty,loss,[transport,handling,fees])};
      setShown({key,items:[item],entered:true});
      return;
    }
    if(!priceIds.length)return;
    const details={
      harvested_kg:qty, loss_fraction:(Number(loss)/100).toFixed(4),
      transport_bdt:transport, handling_bdt:handling, fees_bdt:fees,
    };
    void work(async()=>{
      const items=plot
        ? (await request<{items:Item[]}>('/market/comparisons',{method:'POST',body:JSON.stringify({
          plot_id:plot.id,price_type:type,price_ids:priceIds,...details,
        })})).items
        : await Promise.all(priceIds.map(price_id=>request<Item>('/market/compare',{method:'POST',body:JSON.stringify({
          price_id,...details,
        })})));
      setShown({key,items});
      if(plot)await queries.invalidateQueries({queryKey:['actions']});
    });
  }

  function importQuotes(event:FormEvent<HTMLFormElement>){
    event.preventDefault();
    const form=new FormData(event.currentTarget);
    form.set('permission_confirmed','true');
    void work(async()=>{
      setImported(await request<ImportResult>('/market/imports',{method:'POST',body:form}));
      await pricesQuery.refetch();
    });
  }

  return <>
    <div className="market-topline">
      <label>{t('Price type','দামের ধরন')}
        <select value={type} onChange={event=>{setType(event.target.value as Kind);setEnteredPrice('')}}>
          {Object.entries(kinds).map(([kind,labels])=><option key={kind} value={kind}>{t(...labels)}</option>)}
        </select>
      </label>
      <Link className="btn secondary" href={`/${locale}/marketplace/${farmer?'seller':'browse'}`}>
        {farmer?t('Sell produce','পণ্য বিক্রি করুন'):t('Buy produce','পণ্য কিনুন')}<ArrowRight size={17} aria-hidden/>
      </Link>
    </div>
    {feedback&&<p className={feedback.error?'error':'notice'} role={feedback.error?'alert':'status'}>{feedback.text}</p>}
    <section className="panel">
      <h2>{t('Recorded prices','সংরক্ষিত দাম')} · {cropLabel}</h2>
      {pricesQuery.isPending?<p role="status">{t('Loading prices…','দাম লোড হচ্ছে…')}</p>:
        pricesQuery.isError?<div role="alert"><p>{t('Prices could not load.','দাম লোড করা যায়নি।')}</p>
          <button type="button" className="btn secondary" onClick={()=>void pricesQuery.refetch()}>{t('Retry','আবার চেষ্টা করুন')}</button></div>:
        prices.length?<div className="table-wrap"><table role="table" className="farm-price-table">
          <thead role="rowgroup"><tr role="row"><th scope="col">{t('Market','বাজার')}</th><th scope="col">{t('BDT/kg','টাকা/কেজি')}</th><th scope="col">{t('Date and source','তারিখ ও উৎস')}</th><th scope="col">{t('Track','নজর রাখুন')}</th></tr></thead>
          <tbody role="rowgroup">{prices.map(price=><tr role="row" key={price.id} className="price-row">
            <th role="rowheader" scope="row">{price.market}<small>{price.grade}</small></th>
            <td role="cell"><b>৳{fmt(price.price)}</b><small className="price-phone-unit">{t('per kg','প্রতি কেজি')}</small></td>
            <td role="cell"><time dateTime={price.observed_at}>{price.observed_at}</time><PriceSource meta={price.meta} locale={locale}/></td>
            <td role="cell"><button type="button" className="text-link" disabled={busy||watched.includes(price.id)} onClick={()=>void work(async()=>{
              await request('/market/watchlists',{method:'POST',body:JSON.stringify({market:price.market,target_bdt:price.price})});
              setWatched(previous=>[...previous,price.id]);
              setFeedback({error:false,text:t('Price watch saved','দামের লক্ষ্য সংরক্ষণ হয়েছে')});
            })}><BellPlus size={16} aria-hidden/>{watched.includes(price.id)?t('Saved','সংরক্ষিত'):t('Watch','নজর রাখুন')}</button></td>
          </tr>)}</tbody>
        </table></div>:
        <p>{t('No saved quotes for this crop and price type. Open the official report to look up a price, then enter it below.','এই ফসল ও দামের ধরনে কোনো সংরক্ষিত দর নেই। সরকারি প্রতিবেদন দেখে নিচে দাম লিখুন।')}</p>}
      <a href="https://market.dam.gov.bd/market_daily_price_report" target="_blank" rel="noreferrer" className="text-link">{t('Open DAM daily price report','দৈনিক সরকারি বাজারদর খুলুন')}<ArrowUpRight size={17} aria-hidden/></a>
    </section>
    <div className="market-grid">
      <section className="panel">
        <h2>{t('Estimate after costs','খরচ বাদে কত পাবেন')}</h2>
        <p>{t('Enter 0 if a cost does not apply. The same costs apply to each market here.','কোনো খরচ না থাকলে ০ দিন। এখানে সব বাজারে একই খরচ ধরে হিসাব হবে।')}</p>
        <form onSubmit={compare}>
          {canEnterPrice&&<label>{t('Your quoted price (BDT/kg)','আপনার জানা দর (টাকা/কেজি)')}
            <input type="number" required min=".01" max="100000" step=".01" inputMode="decimal" value={enteredPrice} onChange={e=>setEnteredPrice(e.target.value)}/>
          </label>}
          <div className="form-grid">
            <label>{t('Harvested quantity (kg)','ফসলের পরিমাণ (কেজি)')}<input type="number" inputMode="decimal" required min=".01" max="1000000" step=".01" value={qty} onChange={e=>setQty(e.target.value)}/></label>
            <label>{t('Expected loss (%)','সম্ভাব্য ক্ষতি (%)')}<input type="number" inputMode="decimal" required min="0" max="99.99" step=".01" value={loss} onChange={e=>setLoss(e.target.value)}/></label>
            <label>{t('Transport (BDT)','পরিবহন (টাকা)')}<input type="number" inputMode="decimal" min="0" max="100000000" step=".01" required value={transport} onChange={e=>setTransport(e.target.value)}/></label>
            <label>{t('Handling (BDT)','ওঠানো ও নামানো (টাকা)')}<input type="number" inputMode="decimal" min="0" max="100000000" step=".01" required value={handling} onChange={e=>setHandling(e.target.value)}/></label>
            <label>{t('Fees / storage (BDT)','ফি ও সংরক্ষণ (টাকা)')}<input type="number" inputMode="decimal" min="0" max="100000000" step=".01" required value={fees} onChange={e=>setFees(e.target.value)}/></label>
          </div>
          {prices.length>50&&<p>{t('The first 50 prices are included in this comparison.','এই তুলনায় প্রথম ৫০টি দাম ব্যবহার করা হবে।')}</p>}
          <button className="btn primary full" disabled={busy||(!canEnterPrice&&(pricesQuery.isFetching||!prices.length))}>
            {busy?t('Please wait…','অপেক্ষা করুন…'):canEnterPrice?t('Estimate with this price','এই দর দিয়ে হিসাব করুন'):t('Compare expected proceeds','খরচ বাদে পাওনা তুলনা করুন')}<ArrowRight size={17} aria-hidden/>
          </button>
        </form>
      </section>
      <section className="panel" aria-live="polite">
        <h2>{t('Estimated receipts','আনুমানিক পাওনা')}</h2>
        {stale&&<p role="status" className="farm-message">{t('Inputs changed. Compare again to refresh this estimate.','তথ্য বদলেছে। নতুন হিসাবের জন্য আবার তুলনা করুন।')}</p>}
        {shown&&shown.items.map(item=><div className="net-result" key={item.price_id||item.market+'-'+item.gross_bdt}>
          <div><strong>{item.market}</strong><small>{item.saleable_kg} {t('kg to sell','কেজি বিক্রিযোগ্য')}</small></div>
          <b>৳{fmt(item.net_bdt)}</b><PriceSource meta={item.meta} locale={locale}/>
        </div>)}
        {shown&&!shown.entered&&<details className="farm-advanced" onToggle={event=>setShowChart(event.currentTarget.open)}>
          <summary>{t('View comparison chart','তুলনার চার্ট দেখুন')}</summary>
          {showChart&&<div className="chart small-chart"><ResponsiveContainer width="100%" height="100%">
            <BarChart data={shown.items.map(item=>({market:item.market, receipts:Number(item.net_bdt)}))}>
              <XAxis dataKey="market" tick={false}/><YAxis/><Tooltip/>
              <Bar dataKey="receipts" name={t('Estimated receipts (BDT)','আনুমানিক পাওনা (টাকা)')} fill="#606c38" isAnimationActive={false}/>
            </BarChart>
          </ResponsiveContainer></div>}
        </details>}
        <p>{shown?.entered?t('This estimate uses the price and costs you entered.','এই হিসাব আপনার দেওয়া দর ও খরচ থেকে করা হয়েছে।'):
          shown?t('These estimates use the recorded prices and your costs.','এই হিসাব সংরক্ষিত দাম ও আপনার খরচ থেকে করা হয়েছে।'):
          canEnterPrice?t('Enter a quoted price, your harvest, and costs to see an estimate.','হিসাবের জন্য জানা দর, ফসলের পরিমাণ ও খরচ দিন।'):
          t('Enter your harvest and costs to compare available prices.','তুলনা করতে ফসলের পরিমাণ ও খরচ দিন।')}</p>
      </section>
    </div>
    {farmer&&plot&&<div className="price-support">
      <Link className="text-link" href={`/${locale}/agrorescue`}>{t('Compare individual offers','আলাদা প্রস্তাব তুলনা করুন')}<ArrowRight size={17} aria-hidden/></Link>
      <Link className="text-link" href={`/${locale}/farm-tools#ledger`}>{t('Open plot cash ledger','জমির আয়-ব্যয়ের খাতা খুলুন')}<ArrowRight size={17} aria-hidden/></Link>
    </div>}
    <details className="panel farm-advanced">
      <summary><Upload size={17} aria-hidden/> {t('Import a price CSV','দামের CSV যোগ করুন')}</summary>
      <p>{t('Use BDT/kg and dates in YYYY-MM-DD format. Required columns: market, commodity, price, unit, price_type, grade, observed_at.',
        'টাকা/কেজি ও YYYY-MM-DD তারিখ ব্যবহার করুন। কলাম: market, commodity, price, unit, price_type, grade, observed_at।')}</p>
      <form onSubmit={importQuotes}>
        <div className="form-grid">
          <label>{t('Source name','উৎসের নাম')}<input name="source_name" required/></label>
          <label>{t('Source link','উৎসের লিংক')}<input name="source_url" type="url" required/></label>
          <label>{t('CSV file','CSV ফাইল')}<input name="file" type="file" accept=".csv,text/csv" required/></label>
        </div>
        <label className="checkbox-label"><input type="checkbox" required/>{t('I have permission to use these records.','এই তথ্য ব্যবহারের অনুমতি আছে।')}</label>
        <button type="submit" className="btn secondary" disabled={busy}>{t('Validate and import','যাচাই করে যোগ করুন')}</button>
      </form>
      {imported&&<div role="status">
        <p>{imported.imported} {t('imported','টি যোগ হয়েছে')} · {imported.duplicates} {t('duplicates skipped','টি পুনরাবৃত্ত তথ্য বাদ গেছে')}</p>
        {imported.errors.map(row=><p key={row.row+row.message}>{row.row} · {row.message}</p>)}
      </div>}
    </details>
  </>;
}
