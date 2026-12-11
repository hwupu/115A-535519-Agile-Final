const {spawn} = require('node:child_process');
const {createServer} = require('node:http');
const fs = require('node:fs/promises');
const {existsSync} = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const root = path.resolve(__dirname,'..');
const sleep = ms => new Promise(r=>setTimeout(r,ms));
let chrome, socket, server, profile;
const errors = [];
let n = 0, sid, pending = new Map();
const send = (method, params={}, sessionId=sid) => new Promise((resolve,reject)=>{
  const id=++n; pending.set(id,{resolve,reject});
  socket.send(JSON.stringify({id,method,params,...(sessionId?{sessionId}:{})}));
});
const evaluate = async expression => {
  const result=await send('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true});
  if(result.exceptionDetails) throw Error(JSON.stringify(result.exceptionDetails));
  return result.result.value;
};
const waitFor = async expression => {for(let i=0;i<100;i++){if(await evaluate(expression))return;await sleep(30)}throw Error('Timed out: '+expression)};
const navigate = async url => {await send('Page.navigate',{url});await waitFor("document.readyState === 'complete' && !!window.LabI18n && !!document.querySelector('#main h1')")};
const switchTo = async locale => evaluate(`document.querySelector('[data-language-select]').value=${JSON.stringify(locale)};document.querySelector('[data-language-select]').dispatchEvent(new Event('change',{bubbles:true}));`);
const click = async selector => evaluate(`document.querySelector(${JSON.stringify(selector)}).click()`);
const set = async (selector,value) => evaluate(`document.querySelector(${JSON.stringify(selector)}).value=${JSON.stringify(value)}`);
const submit = async selector => evaluate(`document.querySelector(${JSON.stringify(selector)}).requestSubmit()`);
const route = async route => {await evaluate(`location.hash=${JSON.stringify(route)}`);await sleep(70)};

(async()=>{
  server=createServer(async(req,res)=>{
    try{const file=path.resolve(root,'.'+decodeURIComponent(req.url.split('?')[0]));if(!file.startsWith(root+path.sep))throw Error();const stat=await fs.stat(file);const name=stat.isDirectory()?path.join(file,'index.html'):file;res.setHeader('content-type',({'.js':'text/javascript','.css':'text/css','.html':'text/html','.png':'image/png','.jpg':'image/jpeg'})[path.extname(name)]||'text/plain');res.end(await fs.readFile(name))}catch{res.statusCode=404;res.end('Missing')}
  });await new Promise(r=>server.listen(0,'127.0.0.1',r));
  const base=`http://127.0.0.1:${server.address().port}`;
  const chromePath=process.env.CHROME_PATH||['/Applications/Google Chrome.app/Contents/MacOS/Google Chrome','/usr/bin/chromium','/usr/bin/chromium-browser','/usr/bin/google-chrome'].find(existsSync);
  assert.ok(chromePath,'Set CHROME_PATH to a Chrome or Chromium executable to run browser checks.');
  profile=await fs.mkdtemp(path.join(require('node:os').tmpdir(),'burger-i18n-chrome-'));
  chrome=spawn(chromePath,['--headless','--no-sandbox','--remote-debugging-port=0','--no-first-run','--lang=en-US','--user-data-dir='+profile,'about:blank'],{stdio:['ignore','ignore','pipe']});
  const ws=await new Promise((resolve,reject)=>{let log='';const timer=setTimeout(()=>reject(Error('No DevTools endpoint '+log)),15000);chrome.stderr.on('data',chunk=>{log+=chunk;const m=log.match(/DevTools listening on (ws:\/\/[^\s]+)/);if(m){clearTimeout(timer);resolve(m[1])}});chrome.on('error',reject);chrome.on('exit',code=>reject(Error('Chrome exited '+code+' '+log)))});
  socket=new WebSocket(ws);await new Promise(r=>socket.addEventListener('open',r));
  socket.addEventListener('message',e=>{const m=JSON.parse(e.data);if(m.id){const p=pending.get(m.id);pending.delete(m.id);if(m.error)p.reject(Error(JSON.stringify(m.error)));else p.resolve(m.result)}else if(m.method==='Runtime.exceptionThrown')errors.push(m.params.exceptionDetails)});
  const target=await send('Target.createTarget',{url:'about:blank'},null);sid=(await send('Target.attachToTarget',{targetId:target.targetId,flatten:true},null)).sessionId;
  await send('Page.enable');await send('Runtime.enable');await send('Network.enable');await send('Network.setBlockedURLs',{urls:['*fonts.googleapis.com*','*fonts.gstatic.com*']});
  for(const stage of [1,2,3]){
    await navigate(base+`/stage${stage}/`);await switchTo('en');
    assert.equal(await evaluate('document.documentElement.lang'),'en');
    assert.equal(await evaluate("document.querySelector('.nav a').textContent.trim()"),'Projects');
    assert.match(await evaluate("document.querySelector('.proj h2').textContent"),/thesis/i);
    for(const page of ['projects','results','gacha',...(stage>1?['timer']:[])]){
      await route(page);
      const text=await evaluate("document.querySelector('#main').textContent");
      assert.ok(!/[\u3400-\u9fff]/.test(text),`stage${stage} ${page}: English contains Chinese: ${text}`);
      assert.ok(!/\{\w+\}/.test(text),`stage${stage} ${page}: uninterpolated parameter`);
      await switchTo('zh-TW');assert.match(await evaluate("document.querySelector('#main').textContent"),/[\u3400-\u9fff]/);
      await switchTo('en');
    }
    await route('projects');await click('.proj [data-act="edit-project"]');await switchTo('zh-TW');await submit('[data-form="project"]');
    assert.ok(await evaluate(`JSON.parse(localStorage.getItem('tomato-lab-stage${stage}')).projects[0].i18n.name`),'Saving a pristine sample after switching must preserve translation metadata');
    await switchTo('en');assert.match(await evaluate("document.querySelector('.proj h2').textContent"),/thesis/i);
    const englishSample=await evaluate("document.querySelector('.proj h2').textContent");
    await switchTo('zh-TW');await click('.proj [data-act="edit-project"]');await set('#pn',englishSample);await switchTo('en');await switchTo('zh-TW');
    assert.equal(await evaluate("document.querySelector('#pn').value"),englishSample,'An edited draft matching a target translation must remain a user edit');
    await submit('[data-form="project"]');assert.ok(await evaluate(`!JSON.parse(localStorage.getItem('tomato-lab-stage${stage}')).projects[0].i18n?.name`));
    assert.ok(await evaluate(`!!JSON.parse(localStorage.getItem('tomato-lab-stage${stage}')).projects[0].i18n?.desc`),'Editing the name must preserve description translations');
    await switchTo('en');
    await click('.proj [data-act="edit-item"]');await set('[data-form="edit-item"] input','Custom task 研究 <safe>');await switchTo('zh-TW');await submit('[data-form="edit-item"]');await switchTo('en');
    assert.equal(await evaluate(`JSON.parse(localStorage.getItem('tomato-lab-stage${stage}')).projects[0].items[0].name`),'Custom task 研究 <safe>');
    assert.ok(await evaluate(`!JSON.parse(localStorage.getItem('tomato-lab-stage${stage}')).projects[0].items[0].i18n?.name`));
    await click('[data-act="new-project"]');await submit('[data-form="project"]');
    const error=await evaluate("document.querySelector('#modal .err').textContent");assert.ok(error);
    await switchTo('zh-TW');assert.notEqual(await evaluate("document.querySelector('#modal .err').textContent"),error);
    await set('#pn','User 研究 <safe>');await set('#pd','Draft description 說明');await switchTo('en');
    assert.equal(await evaluate("document.querySelector('#pn').value"),'User 研究 <safe>');
    assert.equal(await evaluate("document.querySelector('#pd').value"),'Draft description 說明');
    await submit('[data-form="project"]');
    const saved=await evaluate(`localStorage.getItem('tomato-lab-stage${stage}')`);
    await switchTo('zh-TW');assert.equal(await evaluate(`localStorage.getItem('tomato-lab-stage${stage}')`),saved);
    await switchTo('en');
    await click('.proj:last-child [data-act="open-add"]');await submit('[data-form="add-item"]');
    const addError=await evaluate("document.querySelector('[data-form=\"add-item\"] input').placeholder");
    assert.match(addError,/task/i);
    assert.equal(await evaluate("document.querySelector('[data-form=\"add-item\"] input').getAttribute('aria-invalid')"),'true');
    await switchTo('zh-TW');assert.match(await evaluate("document.querySelector('[data-form=\"add-item\"] input').placeholder"),/[\u3400-\u9fff]/);
    assert.equal(await evaluate("document.querySelector('[data-form=\"add-item\"] input').getAttribute('aria-invalid')"),'true');
    await switchTo('en');assert.equal(await evaluate("document.querySelector('[data-form=\"add-item\"] input').placeholder"),addError);
    await set('[data-form="add-item"] input','Draft task 未送出');
    await evaluate("document.querySelector('[data-form=\"add-item\"] input').dispatchEvent(new Event('input',{bubbles:true}))");
    assert.equal(await evaluate("document.querySelector('[data-form=\"add-item\"] input').hasAttribute('aria-invalid')"),false);
    assert.notEqual(await evaluate("document.querySelector('[data-form=\"add-item\"] input').placeholder"),addError);
    await switchTo('zh-TW');
    assert.equal(await evaluate("document.querySelector('[data-form=\"add-item\"] input').value"),'Draft task 未送出');
    await submit('[data-form="add-item"]');await click('.proj:last-child [data-act="edit-item"]');
    await set('[data-form="edit-item"] input',' ');await submit('[data-form="edit-item"]');
    assert.equal(await evaluate("document.querySelector('[data-form=\"edit-item\"] input').getAttribute('aria-invalid')"),'true');
    await switchTo('en');assert.match(await evaluate("document.querySelector('[data-form=\"edit-item\"] input').placeholder"),/task/i);
    await set('[data-form="edit-item"] input','Edited task 修改');
    await evaluate("document.querySelector('[data-form=\"edit-item\"] input').dispatchEvent(new Event('input',{bubbles:true}))");
    assert.equal(await evaluate("document.querySelector('[data-form=\"edit-item\"] input').placeholder"),'');
    assert.equal(await evaluate("document.querySelector('[data-form=\"edit-item\"] input').hasAttribute('aria-invalid')"),false);
    await submit('[data-form="edit-item"]');
    await click('.proj:last-child [data-act="del-project"]');await switchTo('en');
    assert.equal(await evaluate("document.querySelector('#toast button').textContent"),'Undo');await click('#toast button');
    assert.equal(await evaluate("document.querySelector('.proj:last-child h2').textContent"),'User 研究 <safe>');
    if(stage>1){
      await click('.proj .name');await sleep(70);
      await click('[data-act="clock-edit"]');await set('[name="mm"]','0');await set('[name="ss"]','3');await switchTo('zh-TW');
      assert.equal(await evaluate("document.querySelector('[name=ss]').value"),'3');await submit('[data-form="clock"]');await click('[data-act="t-main"]');
      await sleep(500);const before=await evaluate("document.querySelector('#clock').textContent");await switchTo('en');
      assert.equal(await evaluate("document.querySelector('[data-act=\"t-main\"]').textContent.trim()"),'Pause');
      assert.ok(await evaluate("document.title.includes('Focus') || document.title.includes('Focusing')"));
      await waitFor(`JSON.parse(localStorage.getItem('tomato-lab-stage${stage}')).coins>=50`);
      assert.match(await evaluate("document.querySelector('.banner').textContent"),/50/);
      await switchTo('zh-TW');assert.match(await evaluate("document.querySelector('.banner').textContent"),/專注/);
      await switchTo('en');
    }
    await send('Emulation.setDeviceMetricsOverride',{width:375,height:812,deviceScaleFactor:1,mobile:false});
    for(const page of ['projects','results','gacha',...(stage>1?['timer']:[])]){
      await route(page);assert.ok(await evaluate('document.documentElement.scrollWidth <= innerWidth'),`stage${stage} ${page}: mobile overflow`);
    }
    await send('Emulation.clearDeviceMetricsOverride');
    console.log(`stage${stage}: routes, language switching, drafts, errors, undo, storage, mobile${stage>1?', active timer/reward':''} passed`);
  }
  await navigate(base+'/stage3/#gacha');
  await evaluate("const d=JSON.parse(localStorage.getItem('tomato-lab-stage3'));d.coins=300;localStorage.setItem('tomato-lab-stage3',JSON.stringify(d));location.reload()");
  await waitFor("document.readyState==='complete' && document.querySelector('[data-act=pull]')");
  await click('[data-act="pull"]');await switchTo('zh-TW');assert.ok(await evaluate("document.querySelector('[data-act=pull]').disabled"));
  await waitFor("!!document.querySelector('.reveal')");await switchTo('en');assert.match(await evaluate("document.querySelector('#rt').textContent"),/You/);
  await click('[data-act="place-close"]');assert.equal(await evaluate("document.querySelectorAll('.scene .it').length"),1);
  await switchTo('zh-TW');assert.match(await evaluate("document.querySelector('.scene .it').getAttribute('aria-label')"),/[\u3400-\u9fff]/);
  await switchTo('en');assert.ok(!/[\u3400-\u9fff]/.test(await evaluate("document.querySelector('.scene .it').getAttribute('aria-label')")));
  console.log('stage3: language switching during gacha animation/reveal and placed item labels passed');
  await navigate(base+'/stage1/');assert.equal(await evaluate('LabI18n.locale'),'en');
  await switchTo('zh-TW');await navigate(base+'/stage2/');assert.equal(await evaluate('LabI18n.locale'),'zh-TW');
  await navigate('file://'+root+'/stage3/index.html');assert.ok(await evaluate("!!document.querySelector('#main h1')"));
  console.log('Shared preference and direct file opening passed');
  assert.deepEqual(errors,[],'Uncaught browser errors');
  console.log('All browser checks passed');
})().catch(e=>{console.error(e);process.exitCode=1}).finally(async()=>{
  if(socket)socket.close();
  if(chrome&&chrome.exitCode===null){const exited=new Promise(r=>chrome.once('exit',r));chrome.kill();await exited;}
  if(server)server.close();
  if(profile)await fs.rm(profile,{recursive:true,force:true});
});
