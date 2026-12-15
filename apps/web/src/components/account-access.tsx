'use client';

import Image from 'next/image';
import Link from 'next/link';
import {useRef, useState, type FormEvent} from 'react';
import {useQuery} from '@tanstack/react-query';
import {ArrowRight, ChartNoAxesCombined, CloudRain, Languages, LoaderCircle, Play, ScanLine, ShieldCheck, Sprout} from 'lucide-react';
import {FRONTEND_PREVIEW, VERCEL_DEMO, request, setSessionToken} from '@/lib/api';
import './account-access.css';
import {ContactFlow} from './contact-flow';

type Locale = 'en' | 'bn';
type Role = 'farmer' | 'customer' | 'admin';
type Purpose = 'login' | 'signup';
type ErrorArea = 'form' | 'demo';

const farmTools = [
  {
    Icon: ScanLine,
    title: {en: 'Crop health', bn: 'ফসলের স্বাস্থ্য'},
    description: {en: 'Screen leaf photos for possible crop problems.', bn: 'পাতার ছবি দিয়ে ফসলের সম্ভাব্য সমস্যা শনাক্ত করুন।'},
  },
  {
    Icon: CloudRain,
    title: {en: 'Rain outlook', bn: 'বৃষ্টির পূর্বাভাস'},
    description: {en: 'Check local rainfall forecasts and plan fieldwork.', bn: 'স্থানীয় বৃষ্টির পূর্বাভাস দেখে মাঠের কাজের পরিকল্পনা করুন।'},
  },
  {
    Icon: ChartNoAxesCombined,
    title: {en: 'Market prices', bn: 'বাজারদর'},
    description: {en: 'Compare prices and connect with growers and buyers.', bn: 'বাজারদর তুলনা করুন এবং কৃষক ও ক্রেতার সঙ্গে যোগাযোগ করুন।'},
  },
];

const accountRoles = [
  {value: 'farmer', title: {en: 'Farmer', bn: 'কৃষক'}, detail: {en: 'Farm tools and sales', bn: 'খামারের কাজ ও ফসল বিক্রি'}},
  {value: 'customer', title: {en: 'Customer', bn: 'ক্রেতা'}, detail: {en: 'Buy produce from growers', bn: 'কৃষকের কাছ থেকে ফসল কিনুন'}},
] as const;

export function AccountAccess({locale, marketplace = false, landing = false}: {
  locale: Locale;
  marketplace?: boolean;
  landing?: boolean;
}) {
  const t = (en: string, bn: string) => locale === 'bn' ? bn : en;
  const [purpose, setPurpose] = useState<Purpose>('login');
  const [recover, setRecover] = useState(false);
  const [channel, setChannel] = useState<'phone' | 'email'>('phone');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [name, setName] = useState('');
  const [age, setAge] = useState('');
  const [role, setRole] = useState<'farmer' | 'customer'>('customer');
  const [error, setError] = useState<{area: ErrorArea; message: string} | null>(null);
  const [busy, setBusy] = useState(false);
  const pending = useRef(false);
  const options = useQuery({
    queryKey: ['auth-options'],
    queryFn: () => request<{demo: boolean; signup: boolean}>('/auth/options'),
    enabled: (!marketplace || VERCEL_DEMO) && !FRONTEND_PREVIEW,
  });

  const showAccountForm = !FRONTEND_PREVIEW && (!VERCEL_DEMO || options.data?.signup === true);
  const demoAvailable = options.data?.demo === true;
  const showDemo = !FRONTEND_PREVIEW && (!marketplace || VERCEL_DEMO)
    && (demoAvailable || (VERCEL_DEMO && options.isPending));
  const isSignup = purpose === 'signup';
  const AccountHeading = landing ? 'h2' : 'h1';
  const title = FRONTEND_PREVIEW ? t('Website preview', 'ওয়েবসাইটের প্রিভিউ')
    : !showAccountForm ? t('Explore AgroSphere', 'অ্যাগ্রোস্ফিয়ার ঘুরে দেখুন')
    : isSignup ? t('Create account', 'অ্যাকাউন্ট তৈরি করুন') : t('Sign in to AgroSphere', 'অ্যাগ্রোস্ফিয়ারে প্রবেশ করুন');
  const contact = channel === 'phone' ? phone : email;
  const mobileFormat = t('Include +880, as in +8801712345678.', '+৮৮০ সহ লিখুন, যেমন +৮৮০১৭১২৩৪৫৬৭৮।');
  const nidFormat = t('Enter exactly 10, 13, or 17 digits.', 'ঠিক ১০, ১৩ অথবা ১৭টি অঙ্ক লিখুন।');

  function selectPurpose(mode: Purpose) {
    if (pending.current) return;
    setPurpose(mode);
    setError(null);
  }

  function finish({token, user}: {token: string; user: {role: Role}}) {
    setSessionToken(token);
    const destination = user.role === 'admin' ? 'marketplace/admin'
      : marketplace || user.role === 'customer' ? 'marketplace' : 'dashboard';
    window.location.assign(`/${locale}/${destination}`);
  }

  async function run(action: () => Promise<void>, area: ErrorArea = 'form') {
    if (pending.current) return;
    pending.current = true;
    setBusy(true);
    setError(null);
    try {
      await action();
    } catch (err) {
      setError({area, message: err instanceof Error ? err.message : t('Please try again.', 'আবার চেষ্টা করুন।')});
    } finally {
      pending.current = false;
      setBusy(false);
    }
  }

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fields = new FormData(e.currentTarget);
    await run(async () => {
      if (!isSignup) {
        finish(await request<Parameters<typeof finish>[0]>('/auth/password', {
          method: 'POST', body: JSON.stringify({contact, password: fields.get('password')}),
        }));
        return;
      }

      const password = String(fields.get('password') || '');
      const confirmPassword = String(fields.get('confirm_password') || '');
      if (password !== confirmPassword) throw new Error(t('Passwords must match.', 'পাসওয়ার্ড দুটি মিলতে হবে।'));

      const profile = {
        name, age: Number(age), role,
        gender: String(fields.get('gender') || ''),
        national_id: String(fields.get('national_id') || ''),
        permanent_address: String(fields.get('permanent_address') || ''),
        present_address: String(fields.get('present_address') || ''),
        ward_number: String(fields.get('ward_number') || ''),
        password, confirm_password: confirmPassword,
      };
      finish(await request<Parameters<typeof finish>[0]>('/auth/signup', {
        method: 'POST', body: JSON.stringify({contact, profile}),
      }));
    });
  }

  function startDemo() {
    void run(async () => {
      const {token} = await request<{token: string}>('/auth/demo', {
        method: 'POST', body: JSON.stringify({name: t('Demo farmer', 'ডেমো কৃষক')}),
      });
      finish({token, user: {role: 'farmer'}});
    }, 'demo');
  }

  const demoButton = showDemo && <button type="button" className="account-button account-demo"
    disabled={busy || !demoAvailable} onClick={startDemo}>
    <Play size={17} aria-hidden="true"/>{t('Explore a demo farm', 'ডেমো খামার দেখুন')}
  </button>;
  const demoError = error?.area === 'demo' && <p className="account-alert" role="alert">{error.message}</p>;

  return <div className={landing ? 'account-access account-landing' : 'account-access'}>
    <header className="account-frame account-header">
      <Link className="account-brand" href={`/${locale}`}>
        <span className="account-mark"><Sprout size={23} aria-hidden="true"/></span>
        AgroSphere
      </Link>
      {landing && <nav className="account-nav" aria-label={t('Explore AgroSphere', 'অ্যাগ্রোস্ফিয়ার ঘুরে দেখুন')}>
        <a href="#farm-tools">{t('Farm tools', 'খামারের টুল')}</a>
        {!FRONTEND_PREVIEW && <Link href={`/${locale}/marketplace/browse`}>{t('Marketplace', 'বাজার')}</Link>}
      </nav>}
      <div className="account-header-actions">
        <Link className="account-language" lang={locale === 'en' ? 'bn' : 'en'}
          href={`/${locale === 'en' ? 'bn' : 'en'}${marketplace ? '/marketplace/auth' : ''}`}>
          <Languages size={17} aria-hidden="true"/>{locale === 'en' ? 'বাংলা' : 'English'}
        </Link>
        {landing && showAccountForm && <a className="account-header-signin" href="#account" onClick={() => selectPurpose('login')}>
          {t('Sign in', 'প্রবেশ করুন')}
        </a>}
      </div>
    </header>

    <main>
      {landing && <>
        <section className="account-frame account-hero" aria-labelledby="farm-heading">
          <Image className="account-farm-art" src="/agrosphere-rice-fields.webp" alt="" fill
            sizes="(max-width: 780px) 1260px, (min-width: 1560px) 1480px, 100vw" preload/>
          <div className="account-hero-copy">
            <h1 id="farm-heading">
              <span className="account-headline-line"><span>{t('From farm', 'খামার থেকে')}</span></span>{' '}
              <span className="account-headline-line"><span>{t('to market', 'বাজারে')}</span></span>
            </h1>
            <p>{t('Check crop leaves, plan for rain, and buy or sell produce in one place.',
              'ফসলের পাতা পরীক্ষা করুন, বৃষ্টির জন্য প্রস্তুতি নিন এবং একই জায়গায় ফসল কিনুন বা বিক্রি করুন।')}</p>
            <div className="account-hero-actions">
              {showAccountForm && <a className="account-button account-start" href="#account" onClick={() => selectPurpose('signup')}>
                {t('Get started', 'শুরু করুন')}<ArrowRight size={18} aria-hidden="true"/>
              </a>}
              {!showAccountForm && !demoAvailable && <a className="account-button account-start" href="#farm-tools">
                {t('Explore farm tools', 'খামারের টুল দেখুন')}<ArrowRight size={18} aria-hidden="true"/>
              </a>}
              {demoButton}
            </div>
            {demoError}
          </div>
        </section>

        <section id="farm-tools" className="account-frame account-tools" aria-label={t('Farm tools', 'খামারের টুল')}>
          <ul>
            {farmTools.map(({Icon, title, description}) => <li key={title.en}>
              <span className="account-tool-icon"><Icon size={23} aria-hidden="true"/></span>
              <div><h2>{title[locale]}</h2><p>{description[locale]}</p></div>
            </li>)}
          </ul>
        </section>
      </>}

      <section id="account" className="account-frame account-entry" aria-labelledby="account-title" tabIndex={landing ? -1 : undefined}>
        <div className="account-form">
          {showAccountForm && <div className="account-mode" role="group" aria-label={t('Account options', 'অ্যাকাউন্টের বিকল্প')}>
            {(['login', 'signup'] as const).map(mode => <button key={mode} type="button"
              aria-pressed={purpose === mode} disabled={busy} onClick={() => selectPurpose(mode)}>
              {mode === 'login' ? t('Sign in', 'প্রবেশ করুন') : t('Sign up', 'অ্যাকাউন্ট খুলুন')}
            </button>)}
          </div>}

          <AccountHeading id="account-title" className="ui-reveal" key={title}>{title}</AccountHeading>
          {showAccountForm && !isSignup && <p className="account-intro">{t(
            'Use your mobile number or email to open your workspace.',
            'আপনার কর্মক্ষেত্র খুলতে মোবাইল নম্বর বা ইমেইল ব্যবহার করুন।',
          )}</p>}
          {FRONTEND_PREVIEW && <p className="account-intro">{t(
            'Sign-in, account creation, and farm tools will be available when the AgroSphere API is connected.',
            'অ্যাগ্রোস্ফিয়ার এপিআই সংযুক্ত হলে সাইন ইন, অ্যাকাউন্ট তৈরি ও খামারের টুল ব্যবহার করা যাবে।',
          )}</p>}
          {VERCEL_DEMO && !showAccountForm && demoAvailable && <p className="account-intro">{t(
            'Start a private demo workspace with a sample farm. Use sample data. Uploaded photos may reset.',
            'নমুনা খামার নিয়ে একটি ব্যক্তিগত ডেমো শুরু করুন। নমুনা তথ্য ব্যবহার করুন। আপলোড করা ছবি মুছে যেতে পারে।',
          )}</p>}
          {VERCEL_DEMO && !showAccountForm && !demoAvailable && options.isSuccess && <p className="account-intro">
            {t('Account access is currently unavailable.', 'অ্যাকাউন্টে প্রবেশের সুবিধা এখন পাওয়া যাচ্ছে না।')}
          </p>}
          {VERCEL_DEMO && options.isError && <p className="account-alert" role="alert">
            {t('The demo service is temporarily unavailable.', 'ডেমো সেবাটি সাময়িকভাবে পাওয়া যাচ্ছে না।')}
          </p>}

          {showAccountForm && <form onSubmit={submit} className="account-fields" aria-busy={busy}>
            {isSignup && <>
              <fieldset className="account-roles" disabled={busy}>
                <legend>{t('Account type', 'অ্যাকাউন্টের ধরন')}</legend>
                <div className="account-role-options">
                  {accountRoles.map(({value, title, detail}) => <label className="account-role" key={value}>
                    <input type="radio" name="role" value={value} checked={role === value} required
                      aria-labelledby={`account-role-${value}`} aria-describedby={`account-role-detail-${value}`}
                      onChange={() => setRole(value)}/>
                    <span>
                      <strong id={`account-role-${value}`}>{title[locale]}</strong>
                      <small id={`account-role-detail-${value}`}>{detail[locale]}</small>
                    </span>
                  </label>)}
                </div>
              </fieldset>

              <label>{t('Full name', 'পুরো নাম')}
                <input name="name" autoComplete="name" value={name} onChange={e => setName(e.target.value)}
                  maxLength={120} required disabled={busy}/>
              </label>
              <div className="account-demographics">
                <label>{t('Age in years', 'বয়স (বছর)')}
                  <input name="age" type="number" min={1} max={120} step={1} value={age}
                    onChange={e => setAge(e.target.value)} required disabled={busy}/>
                </label>
                <label>{t('Gender', 'লিঙ্গ')}
                  <select name="gender" defaultValue="" required disabled={busy}>
                    <option value="" disabled>{t('Choose an option', 'বেছে নিন')}</option>
                    <option value="male">{t('Male', 'পুরুষ')}</option>
                    <option value="female">{t('Female', 'মহিলা')}</option>
                  </select>
                </label>
              </div>

              <fieldset className="account-identity" disabled={busy}>
                <legend>{t('Private signup details', 'নিবন্ধনের ব্যক্তিগত তথ্য')}</legend>
                <label>{t('Bangladesh national ID number', 'বাংলাদেশের জাতীয় পরিচয়পত্র নম্বর')}
                  <input name="national_id" inputMode="numeric" autoComplete="off"
                    pattern="(?:[0-9০-৯]{10}|[0-9০-৯]{13}|[0-9০-৯]{17})" required
                    aria-describedby="nid-format" title={nidFormat}/>
                  <small id="nid-format">{nidFormat}</small>
                </label>
                <label>{t('Permanent address', 'স্থায়ী ঠিকানা')}
                  <textarea name="permanent_address" rows={2} minLength={5} maxLength={500} required/>
                </label>
                <label>{t('Present address', 'বর্তমান ঠিকানা')}
                  <textarea name="present_address" rows={2} minLength={5} maxLength={500} required/>
                </label>
                <label>{t('Ward number', 'ওয়ার্ড নম্বর')}
                  <input name="ward_number" inputMode="numeric" pattern="[0-9]{1,4}" required/>
                </label>
              </fieldset>
            </>}

            <label>{t('Account contact', 'অ্যাকাউন্টের যোগাযোগের মাধ্যম')}
              <select value={channel} disabled={busy} onChange={e => {
                setChannel(e.target.value === 'email' ? 'email' : 'phone');
                setError(null);
              }}>
                <option value="phone">{t('Mobile number', 'মোবাইল নম্বর')}</option>
                <option value="email">{t('Email', 'ইমেইল')}</option>
              </select>
            </label>
            {channel === 'phone' ? <label>
              {t('Mobile number', 'মোবাইল নম্বর')}
              <input type="tel" autoComplete="tel" value={phone} placeholder="+8801712345678"
                onChange={e => setPhone(e.target.value.replace(/[০-৯]/g, digit => String(digit.charCodeAt(0) - 0x09e6)))}
                pattern={'\\+8801[0-9]{9}'} required disabled={busy}
                aria-describedby="bd-phone-hint" title={mobileFormat}/>
              <small id="bd-phone-hint">{mobileFormat}</small>
            </label> : <label>
              {t('Email address', 'ইমেইল ঠিকানা')}
              <input type="email" value={email} onChange={e => setEmail(e.target.value)} autoComplete="email"
                autoCapitalize="none" spellCheck={false} maxLength={254} required disabled={busy}
                placeholder="name@gmail.com"/>
            </label>}
            <label>
              {isSignup ? t('Set password', 'পাসওয়ার্ড দিন') : t('Password', 'পাসওয়ার্ড')}
              <input key={purpose} name="password" type="password" autoComplete={isSignup ? 'new-password' : 'current-password'}
                minLength={isSignup ? 10 : undefined} maxLength={isSignup ? 128 : undefined} required disabled={busy}/>
            </label>
            {!isSignup && <button type="button" className="text-link" onClick={()=>setRecover(true)}>
              {t('Forgot password?', 'পাসওয়ার্ড ভুলে গেছেন?')}
            </button>}
            {isSignup && <label>{t('Confirm password', 'পাসওয়ার্ড আবার লিখুন')}
              <input name="confirm_password" type="password" autoComplete="new-password"
                minLength={10} maxLength={128} required disabled={busy}/>
            </label>}
            {error?.area === 'form' && <p className="account-alert" role="alert">{error.message}</p>}
            <button type="submit" className="account-button account-submit" disabled={busy}>
              {isSignup ? t('Create account', 'অ্যাকাউন্ট তৈরি করুন') : t('Sign in', 'প্রবেশ করুন')}
              {busy ? <LoaderCircle size={18} className="account-spinner" aria-hidden="true"/> : <ArrowRight size={18} aria-hidden="true"/>}
            </button>
          </form>}
          {recover && <ContactFlow locale={locale} close={()=>setRecover(false)}/>}
          {!landing && demoButton}
          {!landing && demoError}
        </div>
      </section>
    </main>

    {landing && <footer className="account-frame account-footer">
      <span>ZYNTRIX AgroSphere AI</span>
      {!FRONTEND_PREVIEW && <nav aria-label={t('More ways to access AgroSphere', 'অ্যাগ্রোস্ফিয়ারে প্রবেশের আরও উপায়')}>
        <Link className="account-footer-market" href={`/${locale}/marketplace/browse`}>
          {t('Marketplace', 'বাজার')}
        </Link>
        {showAccountForm && <Link href={`/${locale}/marketplace/auth`}>
          <ShieldCheck size={16} aria-hidden="true"/>{t('Admin sign in', 'অ্যাডমিন প্রবেশ')}
        </Link>}
      </nav>}
    </footer>}
  </div>;
}
