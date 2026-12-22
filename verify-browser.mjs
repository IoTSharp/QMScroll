// Optional browser check. Run from the project root with Playwright installed.
// Server, temporary browser profile and tabs live only for this invocation.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
const {chromium}=await import(process.env.QM_PLAYWRIGHT||'playwright');
const small=process.argv.includes('--smoke');
const shots=process.argv.includes('--screenshots');
const studies=process.argv.includes('--studies');
const output=process.env.QM_SHOTS_DIR||'output/playwright';
console.log('Playwright',process.pid,process.ppid,new Date().toISOString(),process.argv);
process.env.PORT='0';
process.env.HOST='127.0.0.1';
const {server}=await import('./serve.mjs');
let browser;
const deadline=Date.now()+(small?40000:studies?85000:125000);
const timer=setTimeout(()=>{server.close();browser?.close().catch(()=>{})},deadline-Date.now());
const budget=()=>assert.ok(Date.now()<deadline,'Browser test timed out');
try {
  if(!server.listening) await new Promise(done=>server.once('listening',done));
  const base='http://127.0.0.1:'+server.address().port;
  browser=await chromium.launch({executablePath:process.env.CHROME_PATH,headless:true,timeout:12000});
  const page=await browser.newPage({viewport:{width:1366,height:820},locale:'zh-CN'});
  page.setDefaultTimeout(10000);
  const errors=[],tiles=new Set();
  page.on('pageerror',e=>errors.push(e.message));
  page.on('console',msg=>{if(msg.type()==='error') errors.push(msg.text().slice(0,360))});
  page.on('response',response=>{
    if(response.url().includes('/scroll/')) tiles.add(response.url());
    if(response.status()>=400 && !response.url().endsWith('/favicon.ico')) errors.push(response.url());
  });
  async function capture(name) {
    if(shots) await page.screenshot({path:output+'/'+name+'.jpg',quality:92});
  }
  async function sample(name,duration=2500) {
    budget();
    const stats=await page.evaluate(async ms=>{
      const qm=window.QMScroll3D, t=performance.now(), n=qm.rendering().frames;
      await new Promise(done=>setTimeout(done,ms));
      const end=performance.now(), data=qm.rendering();
      return {...data,measuredMs:Math.round(end-t),fps:+((data.frames-n)*1000/(end-t)).toFixed(1)};
    },small?480:duration);
    console.log(name,JSON.stringify(stats));
    assert.ok(stats.frames>0&&stats.triangles>0);
  }
  async function settle() {
    await page.waitForFunction(()=>!window.QMScroll3D.position().transition,null,{timeout:15500,polling:140});
  }
  const click=s=>page.locator(s).click();
  async function find(id) {
    await page.locator('#atlas-query').fill(id);
    assert.equal(await page.inputValue('#atlas-result'),id);
  }
  try {
    await page.goto(base,{waitUntil:'domcontentloaded',timeout:15000});
    await page.waitForFunction(()=>window.QMScroll3D?.rendering().frames>=2,null,{timeout:22000,polling:180});
    console.log('WebGL',await page.evaluate(()=>{
      const gl=document.querySelector('#scene3d-canvas').getContext('webgl2');
      const info=gl.getExtension('WEBGL_debug_renderer_info');
      return gl.getParameter(info?info.UNMASKED_RENDERER_WEBGL:gl.RENDERER);
    }));
    assert.equal(tiles.size,0);
    await sample('bridge');
    await click('#atlas-toggle');
    await page.waitForFunction(()=>performance.getEntriesByType('resource').some(e=>e.name.includes('/scroll/')));
    assert.equal(await page.inputValue('#atlas-result'),'B029');
    if(!studies) await capture('atlas');
    if(!small || studies) {
      await page.selectOption('#atlas-type','highlights');
      const ids=await page.locator('#atlas-result option').evaluateAll(opts=>opts.map(o=>o.value));
      assert.deepEqual(ids,['B029','S017','G014','B030','B031','B084','B093']);
      for(const id of ids.slice(0,small?1:7)) {
        budget();
        await page.selectOption('#atlas-result',id);
        await click('#atlas-flight');
        await settle();
        await sample(id,550);
        assert.ok(await page.isVisible('#atlas-pin'),id+' pin');
        assert.ok(await page.locator('#atlas-members button').count()>0,id+' links');
        if(studies) await capture(id);
      }
      await page.selectOption('#atlas-type','');
      if(!small) {
        for (const id of ['G046','G047','P003']) {
          budget();
          await find(id);
          await click('#atlas-flight');
          await settle();
          assert.ok(await page.isVisible('#atlas-pin'),id+' pin');
          if(studies) await capture(id);
        }
        await page.locator('#atlas-query').fill('');
      }
    }
    if(!small && !studies) {
      const ready=page.waitForEvent('download');
      await click('#atlas-export');
      const download=await ready;
      try {
        const {entries}=JSON.parse(await readFile(await download.path(),'utf8'));
        assert.ok(entries.length>=900);
        assert.deepEqual(entries.find(e=>e.id==='B029').pixel,[19570,302]);
        assert.equal(entries.filter(e=>e.type==='P'&&e.aboard==='S017').length,3);
        assert.ok(entries.find(e=>e.id==='B031').related.includes('G047'));
        if(shots) await download.saveAs(output+'/QMScroll-atlas.json');
        console.log('Export',entries.length,'entries');
      } finally {await download.delete()}
      await page.selectOption('#atlas-type','partial');
      assert.equal(await page.locator('#atlas-result option').count(),6);
      assert.match(await page.textContent('#atlas-level'),/局部暂配/);
      await page.selectOption('#atlas-type','U');
      assert.ok(await page.isVisible('#atlas-empty'));
      await page.selectOption('#atlas-type','');
      await find('S002');
      assert.match(await page.textContent('#atlas-level'),/船体待辨/);
      await find('S017');
      await click('#atlas-plus');
      await click('#atlas-minus');
      await click('#atlas-flight');
      await settle();
      assert.ok(await page.isVisible('#atlas-pin'));
      await sample('deck');
      await capture('ship');
      await click('#atlas-near');
      await click('#atlas-marks');
      await click('#atlas-marks');
      await find('G014');
      await click('#atlas-members button:first-child');
      assert.equal(await page.inputValue('#atlas-result'),'G014-1');
      await page.selectOption('#atlas-type','');
      await find('R015');
      await click('#atlas-land');
      await settle();
      assert.ok(await page.evaluate(()=>window.QMScroll3D.position().walking));
      await page.keyboard.press('m');
      assert.ok(await page.isVisible('#world-map'));
      await page.keyboard.press('m');
      await page.keyboard.press('f');
      assert.ok(!await page.evaluate(()=>window.QMScroll3D.position().walking));
      await page.keyboard.press('Escape');
      assert.ok(!await page.isVisible('#scroll-atlas'));
      await click('[data-view="vendor"]');
      await settle();
      await sample('vendor');
      assert.equal(await page.evaluate(()=>document.querySelector('#scene3d-canvas').clientHeight),820);
      await capture('vendor');
      await page.setViewportSize({width:390,height:844});
      await click('#atlas-toggle');
      await find('B030');
      await click('#atlas-flight');
      await settle();
      await sample('mobile');
      await capture('mobile');
      assert.ok(await page.evaluate(()=>{
        const panel=document.querySelector('#scroll-atlas');
        return panel.scrollWidth<=panel.clientWidth+1 && document.querySelector('#scene3d-canvas').clientHeight>270;
      }));
      await click('#atlas-close');
      await page.keyboard.press('g');
      assert.ok(await page.isVisible('#scroll-atlas'));
      await page.keyboard.press('Escape');
      await click('#tour');
      assert.ok(await page.evaluate(()=>window.QMScroll3D.position().touring));
      await sample('mobile flight',5000);
      await page.keyboard.down('w');
      try {
        await page.waitForFunction(()=>!window.QMScroll3D.position().touring,null,{polling:50,timeout:3000});
      } finally {await page.keyboard.up('w')}
      await page.setViewportSize({width:1366,height:820});
      await page.keyboard.press('g');
      await find('R021');
      await click('#atlas-land');
      await page.keyboard.down('w');
      try {
        await page.waitForFunction(()=>!window.QMScroll3D.position().transition,null,{polling:60});
      } finally {await page.keyboard.up('w')}
      const position=await page.evaluate(()=>window.QMScroll3D.position());
      assert.ok(position.walking && position.pose[1]<=4.13);
      await page.keyboard.press('Escape');
      await page.keyboard.press('Escape');
      assert.ok(await page.isHidden('#stage3d-overlay'));
    }
    assert.deepEqual(errors,[]);
    console.log('Browser OK',tiles.size,'tiles requested');
  } finally { if(errors.length) console.error(errors.slice(0,5)); }
} finally {
  clearTimeout(timer);
  try {await browser?.close()} finally {server.closeAllConnections();server.close()}
}
