import {expect,test,type Page,type APIRequestContext} from '@playwright/test';
import {readdirSync,readFileSync} from 'node:fs';
import {join} from 'node:path';

const api=process.env.E2E_API_URL||'http://127.0.0.1:8000/api/v1';
const box=process.env.AGRO_TEST_BOX;
test.beforeEach(async({baseURL})=>{
  test.skip(!baseURL||![api,baseURL].every(url=>['localhost','127.0.0.1'].includes(new URL(url).hostname)),
    'Only run with isolated local data');
});
async function account(page:Page,request:APIRequestContext,role='farmer',signIn=true){
  const email=crypto.randomUUID()+'@example.test';
  const password='Sample only 94238';
  const response=await request.post(api+'/auth/signup',{data:{contact:email,profile:{
    name:'Sample',age:30,gender:'skip',national_id:'1234567890',address:'Test farm address',
    role,password,confirm_password:password,
  }}});
  expect(response.ok()).toBeTruthy();
  const {token}=await response.json();
  if(signIn)await page.addInitScript(value=>localStorage.setItem('agrosphere-token',value),token);
  return email;
}

test('farmer uses bilingual cascading areas and opts in after the size popup',async({page,request})=>{
  await account(page,request);
  await page.goto('/en/farms');
  await expect(page.getByText('Add a plot to calculate farmer size.')).toBeVisible();
  await page.getByLabel('Farm name',{exact:true}).fill('Trial farm');
  const combo=(name:string)=>page.getByRole('combobox',{name,exact:true});
  async function choose(name:string,value=''){
    const input=combo(name);
    await input.click();
    if(value)await input.fill(value);
    await expect(page.locator('[role=listbox]:visible [role=option]').first()).toBeVisible();
    await input.press('Enter');
  }
  await choose('Division','ঢাকা');
  await choose('District','Dhaka');
  await choose('Upazila');
  await choose('Union');
  await page.getByLabel('Ward number (manual)').fill('৩');
  await choose('District','Gazipur');
  await expect(combo('Upazila')).toHaveValue('');
  await expect(combo('Union')).toBeDisabled();
  await expect(page.getByLabel('Ward number (manual)')).toHaveValue('');
  await choose('Upazila');await choose('Union');
  await page.getByLabel('Ward number (manual)').fill('২');
  await page.getByRole('button',{name:'Create farm',exact:true}).click();
  await expect(page.getByText('Farm saved',{exact:false})).toBeVisible();
  await page.reload();
  const openFarm=async()=>{
    await page.goto('/en/farms');
    await page.getByRole('link',{name:'Open farm Trial farm'}).click();
  };
  await openFarm();
  await page.getByRole('button',{name:'Edit farm',exact:true}).click();
  await expect(combo('District').first()).toHaveValue('Gazipur');
  await expect(page.getByLabel('Ward number (manual)').first()).toHaveValue('2');
  await page.getByRole('button',{name:'Cancel',exact:true}).click();
  const addPlot=page.getByRole('region',{name:'Add a crop plot'});
  await addPlot.getByLabel('Plot name',{exact:true}).fill('Tomato');
  await addPlot.getByLabel('Area (acres)',{exact:true}).fill('0');
  await expect(addPlot.getByRole('button',{name:'Add plot',exact:true})).toBeDisabled();
  await addPlot.getByLabel('Area (acres)',{exact:true}).fill('0.75');
  await addPlot.getByRole('button',{name:'Add plot',exact:true}).click();
  const dialog=page.getByRole('dialog');
  await expect(dialog).toContainText('Small Farmer');
  await dialog.getByText('Continue').click();
  await dialog.getByText('Maybe later').click();
  await expect(page).toHaveURL(/dashboard#plot-weather/);
  await openFarm();
  await addPlot.getByLabel('Plot name',{exact:true}).fill('Onion');
  await addPlot.getByLabel('Area (acres)',{exact:true}).fill('0.25');
  await addPlot.getByRole('button',{name:'Add plot',exact:true}).click();
  await expect(dialog).toContainText('Medium Farmer');
  await page.keyboard.press('Escape');
  await expect(page).toHaveURL(/dashboard#plot-weather/);
  await openFarm();
  await page.getByRole('article',{name:'Onion'}).getByText('Edit plot details').click();
  const form=page.getByRole('article',{name:'Onion'}).locator('form');
  await form.getByLabel('Area (acres)').fill('4.25');
  await expect(form).toContainText('Large Farmer');
  await form.getByText('Save plot').click();
  await expect(dialog).toContainText('Large Farmer');
  await dialog.getByText('Done').click();
  await page.goto('/en/settings');
  await expect(page.getByText('Rain alerts for tomorrow')).toBeVisible();
  await page.getByText('Manage subscription',{exact:true}).click();
  await page.getByText('Review free trial').click();
  await dialog.getByText('Confirm and start trial').click();
  await expect(page.getByText(/Trial active until/)).toBeVisible();
  await page.getByText('Review Premium').click();
  await expect(dialog).toContainText('Online payments are coming soon. No money will be charged.');
  await dialog.getByText('Save preference').click();
  await page.reload();
  await expect(page.getByText(/Trial active until/)).toBeVisible();
  await expect(page.getByText('Preferred plan · Premium')).toBeVisible();
});

test('Bangla mobile customer manages a preference without plots or starting trial',async({page,request})=>{
  await page.setViewportSize({width:360,height:780});
  await account(page,request,'customer');
  await page.goto('/bn/marketplace/account');
  await page.getByRole('link',{name:'সাবস্ক্রিপশন পরিচালনা',exact:true}).click();
  await expect(page.getByRole('article')).toHaveCount(3);
  await page.getByText('দেখুন স্ট্যান্ডার্ড').click();
  const dialog=page.getByRole('dialog');
  await expect(dialog).toContainText('SSLCOMMERZ');
  await expect(dialog.locator('input')).toHaveCount(0);
  await dialog.getByText('পছন্দ সংরক্ষণ করুন').click();
  await page.reload();
  await expect(page.getByText('পছন্দের প্ল্যান · স্ট্যান্ডার্ড')).toBeVisible();
  await expect(page.getByText('ট্রায়াল নেওয়া যাবে')).toBeVisible();
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
});

test('local recovery code works and the farmer can verify alerts',async({page,request})=>{
  test.skip(!box,'Requires the private local test outbox');
  const email=await account(page,request,'farmer',false);
  const files=()=>readdirSync(box!).filter(f=>f.endsWith('.txt'));
  async function readCode(previous:string[]){
    await expect.poll(()=>files().length).toBeGreaterThan(previous.length);
    const file=files().find(f=>!previous.includes(f))!;
    return readFileSync(join(box!,file),'utf8').match(/[0-9]{6}/)![0];
  }
  await page.goto('/en');
  const before=files();
  await page.getByText('Forgot password?').click();
  const dialog=page.getByRole('dialog');
  await dialog.getByLabel('Email or Bangladesh mobile number').fill(email);
  await dialog.getByText('Send code').click();
  await expect(dialog.getByRole('button',{name:/Resend code/})).toBeDisabled();
  await dialog.getByLabel('Six-digit code').fill(await readCode(before));
  await dialog.getByText('Verify code').click();
  const password='Sample-replacement-9278';
  await dialog.getByLabel('New password').fill(password);
  await dialog.getByLabel('Confirm password').fill(password);
  await dialog.getByText('Save new password').click();
  await expect(dialog).toContainText('Password changed.');
  await dialog.getByText('Back to sign in').click();
  await page.getByLabel('Email or phone number').fill(email);
  await page.getByLabel('Password',{exact:true}).fill(password);
  await page.locator('form').getByRole('button',{name:'Sign in',exact:true}).click();
  await expect(page).toHaveURL(/dashboard/);
  await page.goto('/en/history');
  const previous=files();
  await page.getByText('Verify email').click();
  await dialog.getByText('Send code').click();
  await dialog.getByLabel('Six-digit code').fill(await readCode(previous));
  await dialog.getByText('Verify code').click();
  await expect(dialog).toContainText('Verified.');
  await dialog.getByText('Close').click();
  await page.getByLabel(/I agree to receive rain alerts/).check();
  await expect(page.getByText('Preferences saved.')).toBeVisible();
  await page.reload();
  await expect(page.getByLabel(/I agree to receive rain alerts/)).toBeChecked();
});

test('Bangla mobile farm handles retry, empty results and ward validation',async({page,request})=>{
  await page.setViewportSize({width:360,height:780});
  await account(page,request);
  await page.route('**/locations/bangladesh?level=division',route=>route.fulfill({status:503,json:{}}),{times:1});
  await page.goto('/bn/farms');
  await page.getByText('তালিকা পাওয়া যায়নি। আবার চেষ্টা করুন').click();
  const division=page.getByRole('combobox',{name:'বিভাগ',exact:true});
  await division.fill('absent area');
  await expect(page.getByText('ফল পাওয়া যায়নি')).toBeVisible();
  await division.fill('Dhaka');
  await page.getByRole('option',{name:/ঢাকা/}).click();
  for(const name of ['জেলা','উপজেলা','ইউনিয়ন']){
    await page.getByRole('combobox',{name,exact:true}).click();
    await page.locator('[role=listbox]:visible [role=option]').first().click();
  }
  const ward=page.getByLabel('ওয়ার্ড নম্বর (নিজে লিখুন)');
  await ward.fill('০');
  await expect(page.getByText('১ থেকে ৯৯৯ পর্যন্ত পূর্ণ সংখ্যা লিখুন।')).toBeVisible();
  await ward.fill('৫');
  await page.getByLabel('খামারের নাম',{exact:true}).fill('নমুনা খামার');
  await page.getByRole('button',{name:'খামার তৈরি করুন',exact:true}).click();
  await expect(page.getByText('খামার সংরক্ষিত হয়েছে')).toBeVisible();
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
});

test('disabled recovery explains unavailability and allows return',async({page})=>{
  await page.route('**/auth/recovery/options',route=>route.fulfill({json:{email:'off',sms:'off'}}));
  await page.goto('/en');
  await page.getByText('Forgot password?').click();
  const dialog=page.getByRole('dialog');
  await expect(dialog).toContainText('Password recovery is unavailable');
  await expect(dialog.getByText('Send code')).toBeDisabled();
  await dialog.getByText('Back to sign in').click();
  await expect(page.getByText('Forgot password?')).toBeFocused();
});
