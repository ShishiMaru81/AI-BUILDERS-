import {readFile} from 'node:fs/promises';
import {expect, test} from '@playwright/test';

test('a signed-in grower sees their private profile photo on desktop and phone', async ({page}) => {
  const photo = await readFile('public/crops/tomato.jpg');
  const ownerToken = 'fixture-photo-owner';
  const otherToken = 'fixture-profile-without-photo';
  await page.addInitScript(token=>localStorage.setItem('agrosphere-token', token), ownerToken);
  await page.route('**/api/v1/**', async route=>{
    const path = new URL(route.request().url()).pathname;
    const owner = route.request().headers()['authorization'] === 'Bearer ' + ownerToken;
    if (path.endsWith('/me/signup-photo')) {
      expect(owner).toBe(true);
      await route.fulfill({body:photo,contentType:'image/jpeg',headers:{'Cache-Control':'no-store'}});
    } else if (path.endsWith('/me')) {
      await route.fulfill({json:{
        id:owner?'fixture-owner':'fixture-second-grower', name:owner?'Photo owner':'Another grower',
        role:'farmer', email:'fixture@example.test', has_signup_photo:owner,
        preferences:{language:'en',theme:'light',retraining_consent:false},
      }});
    } else {
      await route.fulfill({json:[]});
    }
  });

  await page.setViewportSize({width:1280,height:800});
  expect((await page.goto('/en/dashboard'))?.ok()).toBe(true);
  const rail = page.locator('.farm-rail');
  const avatar = rail.getByRole('img',{name:'Your profile photo'});
  await expect(avatar).toBeVisible();
  await expect.poll(()=>avatar.evaluate((image:HTMLImageElement)=>image.naturalWidth)).toBeGreaterThan(0);
  const photoUrl = await avatar.getAttribute('src');
  expect(photoUrl).toMatch(/^blob:/);
  await expect(rail.getByRole('link',{name:/Photo owner/})).toBeInViewport();

  await page.setViewportSize({width:390,height:850});
  await page.getByRole('button',{name:'More',exact:true}).click();
  const sheet = page.getByRole('dialog',{name:'More tools'});
  await expect(sheet.getByRole('img',{name:'Your profile photo'})).toHaveAttribute('src',photoUrl!);
  await sheet.getByRole('button',{name:'Close menu'}).click();

  await page.evaluate(token=>{
    localStorage.setItem('agrosphere-token',token);
    window.dispatchEvent(new Event('agrosphere-session'));
  },otherToken);
  await page.getByRole('button',{name:'More',exact:true}).click();
  await expect(sheet.getByRole('link',{name:/Another grower/})).toBeVisible();
  await expect(sheet.getByRole('img',{name:'Your profile photo'})).toHaveCount(0);
  await expect.poll(()=>page.evaluate(url=>fetch(url!).then(()=>false,()=>true),photoUrl)).toBe(true);
});
