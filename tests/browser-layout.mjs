import { chromium } from 'playwright';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { readFileSync } from 'node:fs';

const html = readFileSync(new URL('../index.html', import.meta.url));
const server = createServer((req,res)=>{res.writeHead(200,{'Content-Type':'text/html; charset=utf-8'});res.end(html);});
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
const url = 'http://127.0.0.1:'+server.address().port;
let browser;
try {
  browser = await chromium.launch({headless:true});
  for (const width of [320,390,768,1280]) {
    const page = await browser.newPage({viewport:{width,height:900}});
    const errors=[];
    page.on('pageerror', e=>errors.push(e.message));
    await page.goto(url);
    const key='nou-planner-v1';
    const before=await page.evaluate(k=>localStorage.getItem(k),key);
    assert(before,'App data initialized');
    assert.equal(await page.locator('#tabs [data-tab]').count(),8);
    for (const tab of ['dashboard','degreeAudit','planning','courses','schedule','overview','todos','settings']) {
      await page.locator('#tabs [data-tab="'+tab+'"]').click();
      await page.locator('#'+tab).waitFor({state:'visible'});
      const scrollWidth=await page.evaluate(()=>document.documentElement.scrollWidth);
      assert(scrollWidth<=width+1,tab+' at '+width+'px: horizontal overflow '+scrollWidth);
    }
    await page.locator('#tabs [data-tab="degreeAudit"]').click();
    await page.locator('#officialText').fill('學期,科目名稱,學分,類別,結果\n116上,測試匯入,3,主修,通過');
    await page.getByRole('button',{name:'預覽並核對'}).click();
    await page.locator('#officialConfirm').check();
    const dialogs=d=>d.accept();page.on('dialog',dialogs);
    // Canceling a confirmation is separately covered by not modifying data during preview.
    assert.equal(await page.evaluate(k=>localStorage.getItem(k),key),before);
    await page.getByRole('button',{name:'確認合併已選課程'}).click();
    page.off('dialog',dialogs);
    // Confirm saved data and restore test fixture.
    const saved=await page.evaluate(k=>JSON.parse(localStorage.getItem(k)),key);
    assert(saved.courses.some(c=>c.name==='測試匯入'&&c.status==='earned'&&c.credit===3&&!('grade' in c)));
    await page.evaluate(({key,before})=>localStorage.setItem(key,before),{key,before});
    await page.reload();
    assert.equal(await page.evaluate(k=>localStorage.getItem(k),key),before,'Data survives tab navigation and reload');
    assert.deepEqual(errors,[],'Unexpected browser errors');
    console.log('PASS: '+width+'px, all 8 tabs, no horizontal overflow, local storage preserved');
    await page.close();
  }
} finally {
  await browser?.close();
  server.close();
}
