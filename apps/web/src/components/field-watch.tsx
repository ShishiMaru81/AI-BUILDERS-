'use client';

import dynamic from 'next/dynamic';
import Link from 'next/link';
import {useEffect, useMemo, useState} from 'react';
import {useQuery} from '@tanstack/react-query';
import {ArrowLeft, CalendarDays, MapPin, Satellite} from 'lucide-react';
import {API, formatTime, getSessionToken, request} from '@/lib/api';
import type {Farm, Plot} from '@/lib/types';
import type {Position} from './field-map';
import {number, type Locale} from './farm-tools-data';

const FieldMap = dynamic(() => import('./field-map'), {ssr: false});
const EMPTY: Position[] = [];
type Layer = 'ndvi' | 'natural' | 'decline';
type Capture = {
  id: string; version: string; captured_at: string; corners: [Position, Position, Position, Position];
  median_ndvi: number; coverage: number; pixels: number; scene_id: string;
  comparison: {with_id: string; previous_at: string; delta: number; days_apart: number; common_coverage: number; highlight: boolean} | null;
};
type Report = {
  id: string; from: string; until: string; status: string; observation_id: string | null; last_clear_at: string | null;
};
type Watch = {
  boundary: {
    vertices: Position[]; enabled: boolean; version: string; status: string;
    last_checked: string | null; requested_at: string | null; next_report_at: string | null;
  } | null;
  observations: Capture[]; reports: Report[];
};

function useFieldImage(path: string | undefined) {
  const [image, setImage] = useState<{path: string; url: string}>();
  const [failure, setFailure] = useState<string>();
  useEffect(() => {
    if (!path) return;
    const abort = new AbortController();
    let url: string | undefined;
    void fetch(API + path, {headers: {Authorization: 'Bearer ' + getSessionToken()}, signal: abort.signal})
      .then(response => {
        if (!response.ok) throw new Error('Image unavailable');
        return response.blob();
      })
      .then(blob => {
        if (!abort.signal.aborted) {
          url = URL.createObjectURL(blob);
          setImage({path, url});
        }
      })
      .catch(() => {if (!abort.signal.aborted) setFailure(path)});
    return () => {
      abort.abort();
      if (url) URL.revokeObjectURL(url);
    };
  }, [path]);
  return {url: image?.path === path ? image?.url : undefined, failed: !!path && failure === path};
}

export function FieldWatch({plot, farm, locale, userId, selection}: {
  plot: Plot; farm: Farm; locale: Locale; userId: string; selection?: string;
}) {
  const t = (en: string, bn: string) => locale === 'bn' ? bn : en;
  const path = '/plots/' + plot.id + '/field-watch';
  const farmHref = '/' + locale + '/farms/' + farm.id;
  const href = farmHref + '/field-watch/' + plot.id;
  const query = useQuery({
    queryKey: ['field-watch', userId, plot.id, selection],
    queryFn: ({signal}) => request<Watch>(path + (selection ? '?focus=' + encodeURIComponent(selection) : ''), {signal}),
    refetchInterval: ({state}) => state.data?.boundary?.requested_at ? 8_000 : 60_000,
    retry: false,
  });
  const [draft, setDraft] = useState<Position[]>();
  const [selectedId, setSelectedId] = useState<string>();
  const [selectedLayer, setLayer] = useState<Layer>();
  const [earlier, setEarlier] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const saved = query.data?.boundary;
  const editing = draft !== undefined || query.isSuccess && !saved;
  const vertices = draft ?? saved?.vertices ?? EMPTY;
  const observations = query.data?.observations ?? [];
  const reports = query.data?.reports ?? [];
  const focusedReport = reports.find(item => item.id === selection);
  const active = observations.find(item => item.id === (selectedId ?? focusedReport?.observation_id ?? selection))
    ?? observations.find(item => item.version === saved?.version);
  const layer = selectedLayer ?? (active?.id === selection && active?.comparison?.highlight ? 'decline' : 'ndvi');
  const prior = observations.find(item => item.id === active?.comparison?.with_id);
  const visible = earlier && prior ? prior : active;
  const visibleLayer = earlier && layer === 'decline' ? 'ndvi' : layer;
  const imagePath = !editing && visible ? path + '/images/' + visible.id + '/' + visibleLayer : undefined;
  const image = useFieldImage(imagePath);
  const overlay = useMemo(() => image.url && visible
    ? {url: image.url, corners: visible.corners} : undefined, [image.url, visible]);
  const center: Position = vertices[0] ?? [farm.longitude ?? 90.42, farm.latitude ?? 23.81];
  const mapVertices = !editing && visible && visible.version !== saved?.version ? EMPTY : vertices;
  const status: Record<string, string> = {
    ready: t('Clear satellite image available', 'পরিষ্কার স্যাটেলাইট ছবি পাওয়া গেছে'),
    pending: t('Waiting for the first satellite check', 'প্রথম স্যাটেলাইট পরীক্ষার অপেক্ষায়'),
    no_clear: t('No clear image available for this period', 'এই সময়ের পরিষ্কার ছবি পাওয়া যায়নি'),
    no_capture: t('No satellite capture available for this period', 'এই সময়ে স্যাটেলাইট ছবি পাওয়া যায়নি'),
    too_small: t('Too few usable pixels for this plot', 'এই জমিতে যথেষ্ট ব্যবহারযোগ্য পিক্সেল নেই'),
    provider_error: t('Satellite service could not complete the check', 'স্যাটেলাইট সেবা পরীক্ষা শেষ করতে পারেনি'),
  };
  async function change(suffix: string, method: string, body: object | undefined, message: string) {
    setBusy(true);setNotice('');setError('');
    try {
      await request(path + suffix, {method, body: body ? JSON.stringify(body) : undefined});
      await query.refetch();
      setDraft(undefined);setNotice(message);
    } catch (failure) {setError((failure as Error).message)}
    finally {setBusy(false)}
  }
  function add(point: Position) {
    setDraft(previous => (previous ?? vertices).length < 50 ? [...(previous ?? vertices), point] : previous);
  }
  function choose(id: string | undefined) {
    setSelectedId(id);setLayer('ndvi');setEarlier(false);
  }
  const moment = (value: string) => formatTime(value, locale);
  const percent = (value: number) => number(value * 100, locale, 0) + '%';

  return <section className="field-watch" aria-labelledby="field-watch-title">
    <Link className="farm-inline-link" href={'/' + locale + '/farms'}><ArrowLeft size={17} aria-hidden/>{t('Back to farms and plots', 'খামার ও জমির তালিকায় ফিরুন')}</Link>
    <header className="farm-page-heading"><div>
      <h1 id="field-watch-title">{t('Field Watch', 'জমির নজরদারি')}</h1>
      <p>{plot.name} · {farm.name}</p>
    </div><Satellite aria-hidden/></header>

    {query.isPending ? <p role="status">{t('Loading field monitoring…', 'নজরদারির তথ্য লোড হচ্ছে…')}</p> :
      query.isError ? <div className="panel">
        <p role="alert">{t('Could not load Field Watch.', 'জমির নজরদারি লোড করা যায়নি।')}</p>
        <button type="button" className="btn secondary" onClick={() => void query.refetch()}>{t('Try again', 'আবার চেষ্টা করুন')}</button>
      </div> : <>
        {error && <p className="error" role="alert">{error}</p>}
        {notice && <p role="status">{notice}</p>}
        <section className="panel field-watch-visual">
          <div className="row between wrap">
            <h2>{editing ? t('Draw your plot boundary', 'জমির সীমানা আঁকুন') : t('Satellite view', 'স্যাটেলাইটের দৃশ্য')}</h2>
            {!editing && saved && <button className="btn secondary" type="button" onClick={() => setDraft(saved.vertices)}>
              {t('Edit boundary', 'সীমানা বদলান')}
            </button>}
          </div>
          {editing && <p>{t('Tap the plot corners in order. Saving closes the outline. Enabling monitoring shares the field area with the satellite catalog.',
            'ক্রম ধরে জমির কোণগুলোতে চাপ দিন। সংরক্ষণ করলে সীমানা বন্ধ হবে। নজরদারি চালু করলে জমির এলাকা স্যাটেলাইট ক্যাটালগে পাঠানো হবে।')}</p>}
          {!editing && saved && <p role="status">{!saved.enabled ? t('Monitoring is paused', 'নজরদারি বন্ধ আছে')
            : saved.requested_at ? t('Satellite check queued', 'স্যাটেলাইট পরীক্ষা অপেক্ষায়')
            : status[saved.status]}</p>}
          {!editing && visible && <>
            <div className="row wrap field-watch-layers" aria-label={t('Satellite layers', 'স্যাটেলাইট স্তর')}>
              {([['ndvi', 'Vegetation (NDVI)', 'গাছের সবুজভাব (NDVI)'], ['natural', 'Natural color', 'প্রাকৃতিক রং'],
                ...(active?.comparison?.highlight && !earlier ? [['decline', 'Decline areas', 'সবুজভাব কমেছে']] : [])] as [Layer, string, string][])
                .map(([kind, en, bn]) => <button key={kind} className="btn secondary" type="button" aria-pressed={layer === kind}
                  onClick={() => setLayer(kind)}>{t(en, bn)}</button>)}
            </div>
            <p>{t('Image captured', 'ছবিটি তোলা হয়েছে')} <strong>{moment(visible.captured_at)}</strong></p>
          </>}
          <FieldMap key={editing ? 'draw' : 'watch'} center={center} vertices={mapVertices} overlay={overlay}
            onPoint={editing ? add : undefined} label={t('Plot boundary map', 'জমির সীমানার মানচিত্র')}
            unavailable={t('The map is unavailable. You can still enter corner coordinates or view the dated image.',
              'মানচিত্র দেখা যাচ্ছে না। কোণের স্থানাঙ্ক লিখতে বা তারিখসহ ছবি দেখতে পারেন।')}/>
          {!editing && visible && image.failed && <p role="alert">{t('Could not load this satellite layer.', 'স্যাটেলাইট স্তরটি লোড করা যায়নি।')}</p>}
          {!editing && image.url && <details className="field-image-fallback">
            <summary>{t('View image without the map', 'মানচিত্র ছাড়াই ছবি দেখুন')}</summary>
            {/* eslint-disable-next-line @next/next/no-img-element -- Authorized satellite image is an in-memory blob. */}
            <img src={image.url} alt={t('Satellite layer clipped to the plot', 'জমির সীমানার ভেতরের স্যাটেলাইট ছবি')}/>
          </details>}
          {editing ? <>
            <div className="row wrap field-watch-actions">
              <button type="button" className="btn secondary" onClick={() => setDraft(vertices.slice(0,-1))} disabled={!vertices.length || busy}>
                {t('Undo corner', 'শেষ কোণ সরান')}
              </button>
              <button type="button" className="btn secondary" onClick={() => setDraft([])} disabled={!vertices.length || busy}>
                {t('Start over', 'আবার আঁকুন')}
              </button>
              {saved && <button type="button" className="btn secondary" onClick={() => setDraft(undefined)} disabled={busy}>{t('Cancel', 'বাতিল')}</button>}
            </div>
            <details><summary>{t('Enter a corner by coordinates', 'স্থানাঙ্ক দিয়ে কোণ দিন')}</summary>
              <form onSubmit={event => {
                event.preventDefault();
                const form = event.currentTarget, values = new FormData(form);
                add([Number(values.get('longitude')), Number(values.get('latitude'))]);form.reset();
              }}>
                <div className="form-grid">
                  <label>{t('Latitude', 'অক্ষাংশ')}<input name="latitude" type="number" step="any" min={20} max={27} required/></label>
                  <label>{t('Longitude', 'দ্রাঘিমাংশ')}<input name="longitude" type="number" step="any" min={88} max={93} required/></label>
                </div>
                <button type="submit" className="btn secondary">{t('Add corner', 'কোণ যোগ করুন')}</button>
              </form>
            </details>
            <p>{number(vertices.length, locale, 0)} {t('corners added', 'টি কোণ যোগ হয়েছে')}</p>
            <button type="button" className="btn primary" disabled={vertices.length < 3 || busy} onClick={() => void change(
              '', 'PUT', {vertices, enabled: saved?.enabled ?? false}, t('Boundary saved.', 'সীমানা সংরক্ষিত।'))}>
              {t('Save boundary', 'সীমানা সংরক্ষণ করুন')}
            </button>
          </> : saved && <div className="row wrap field-watch-actions">
            <button className="btn primary" type="button" disabled={busy} onClick={() => void change(
              '', 'PUT', {vertices, enabled: !saved.enabled}, saved.enabled ? t('Monitoring paused.', 'নজরদারি বন্ধ।') : t('Monitoring enabled. First check queued.', 'নজরদারি চালু। প্রথম পরীক্ষা অপেক্ষায়।'))}>
              {saved.enabled ? t('Pause monitoring', 'নজরদারি বন্ধ করুন') : t('Enable monitoring', 'নজরদারি চালু করুন')}
            </button>
            {saved.enabled && <button className="btn secondary" type="button" disabled={busy || !!saved.requested_at}
              onClick={() => void change('/check', 'POST', undefined, t('Satellite check queued.', 'স্যাটেলাইট পরীক্ষা অপেক্ষায়।'))}>
              {t('Check for new imagery', 'নতুন ছবি খুঁজুন')}
            </button>}
            {saved.last_checked && <small>{t('Last checked', 'শেষ পরীক্ষা')} {moment(saved.last_checked)}</small>}
          </div>}
        </section>

        {!editing && active && <section className="panel">
          <h2>{t('Vegetation comparison', 'গাছের সবুজভাবের তুলনা')}</h2>
          <dl className="farm-tool-totals">
            <div><dt>{t('Median NDVI', 'মধ্যম NDVI')}</dt><dd>{number(active.median_ndvi, locale, 2)}</dd></div>
            <div><dt>{t('Usable field area', 'ব্যবহারযোগ্য জমির অংশ')}</dt><dd>{percent(active.coverage)}</dd></div>
            <div><dt>{t('Change on comparable pixels', 'একই পিক্সেলে পরিবর্তন')}</dt>
              <dd>{active.comparison ? number(active.comparison.delta, locale, 2) : '—'}</dd></div>
          </dl>
          {prior && active.comparison && <div className="row wrap field-watch-layers">
            <button type="button" className="btn secondary" aria-pressed={earlier} onClick={() => {setEarlier(true);if (layer === 'decline') setLayer('ndvi')}}>
              {t('Before', 'আগের ছবি')} · {moment(prior.captured_at)}
            </button>
            <button type="button" className="btn secondary" aria-pressed={!earlier} onClick={() => setEarlier(false)}>
              {t('Selected capture', 'নির্বাচিত ছবি')} · {moment(active.captured_at)}
            </button>
          </div>}
          {active.comparison?.highlight && <p>{t('Vegetation declined. Check the highlighted area for changes on the ground.',
            'গাছের সবুজভাব কমেছে। চিহ্নিত অংশে কী পরিবর্তন হয়েছে মাঠে গিয়ে দেখুন।')}</p>}
          {observations.filter(item => item.version === active.version).length > 1 && <details>
            <summary>{t('Vegetation trend', 'গাছের সবুজভাবের ধারা')}</summary>
            <ul className="field-watch-reports">
              {observations.filter(item => item.version === active.version).map(item => <li key={item.id} className="row wrap between">
                <button type="button" className="text-link" onClick={() => choose(item.id)}>{moment(item.captured_at)}</button>
                <strong>NDVI {number(item.median_ndvi, locale, 2)}</strong>
              </li>)}
            </ul>
          </details>}
          {observations.length > 1 && <label>{t('Capture history', 'আগের ছবিগুলো')}
            <select value={active.id} onChange={event => choose(event.target.value)}>
              {observations.map(item => <option key={item.id} value={item.id}>
                {moment(item.captured_at)} · NDVI {number(item.median_ndvi, locale, 2)}
              </option>)}
            </select>
          </label>}
        </section>}

        {saved && <section className="panel">
          <h2><CalendarDays size={19} aria-hidden/> {t('Weekly reports', 'সাপ্তাহিক প্রতিবেদন')}</h2>
          {focusedReport && <p role="status">{t('Opened report', 'খোলা প্রতিবেদন')} · {status[focusedReport.status]}</p>}
          {saved.enabled && saved.next_report_at && <p>{t('Current report period ends', 'বর্তমান প্রতিবেদন সময়কাল শেষ হবে')} {moment(saved.next_report_at)}</p>}
          {reports.length ? <ul className="field-watch-reports">
            {reports.map(report => <li key={report.id}>
              <div><Link className="text-link" href={href + '/' + report.id}>{moment(report.from)} – {moment(report.until)}</Link>
                <p>{status[report.status]}{report.last_clear_at && ' · ' + moment(report.last_clear_at)}</p></div>
            </li>)}
          </ul> : <p>{t('Weekly reports will appear here after monitoring starts.', 'নজরদারি শুরু হলে সাপ্তাহিক প্রতিবেদন এখানে দেখা যাবে।')}</p>}
        </section>}
        <p className="helper field-watch-source"><MapPin size={15} aria-hidden/> {t('NDVI measures crop greenness. Clouds and narrow plots can limit results.',
          'NDVI গাছের সবুজভাব মাপে। মেঘ ও সরু জমির কারণে ফল সীমিত হতে পারে।')}{' '}
          <a className="text-link" href="https://github.com/Element84/earth-search" target="_blank" rel="noreferrer">
            Copernicus Sentinel-2 · Element 84 Earth Search
          </a>
        </p>
      </>}
  </section>;
}
