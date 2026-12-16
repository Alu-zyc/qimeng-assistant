'use strict';
const fs=require('node:fs'),p=require('node:path'),cp=require('node:child_process'),assert=require('node:assert/strict');
const {root,runtime,artifacts}=require('./package.cjs');
const local=require.main===module?p.join(artifacts,'ui-'+Date.now()):process.env.QM_TEST_DIR;
const shots=p.join(local,'shots'),demo=p.join(local,'卡片','雨巷来信');
if(require.main===module) {
  fs.mkdirSync(shots,{recursive:true});
  fs.mkdirSync(demo,{recursive:true});
  fs.mkdirSync(p.join(local,'profile'),{recursive:true});
  const json=(path,data)=>fs.writeFileSync(path,JSON.stringify(data,null,2));
  json(p.join(local,'profile','settings.json'),{roots:[p.dirname(demo)],folders:[],bindings:{}});
  json(p.join(demo,'card.json'),{name:'雨巷来信',formatVersion:1,language:'zh-Hans',type:'story',media:{}});
  fs.writeFileSync(p.join(demo,'definition.md'),'你是负责派送信件的邮差。');
  fs.writeFileSync(p.join(demo,'welcome.md'),'他快步赶来，递上一封没写地址的信。');
  console.log('UI output:',local);
  cp.execFileSync(runtime(),['.','--smoke','--disable-gpu'],{cwd:root,env:{...process.env,QM_DATA_DIR:p.join(local,'profile'),QM_TEST_DIR:local},
    windowsHide:true,stdio:'inherit',timeout:180000});
}
let copied='',playCalls=0;
const errors=[];
exports.before=win=>{
  const wc=win.webContents;wc.setBackgroundThrottling(false);
  wc.on('console-message',event=>{
    if (event.level==='error'||event.level==='warning') {
      const line=event.message||'';
      if (!/Electron Security Warning|ERR_BLOCKED_BY_CLIENT/.test(line)) {errors.push(line);console.log('Renderer:',line)}
    }
  });
  wc.session.protocol.handle('https',req=>{
    if(new URL(req.url).hostname!=='qm.invalid')return new Response('No external resources during smoke tests',{status:404});
    const i=parseInt(req.url.match(/(\d+)\./)?.[1]||'1');
    const svg=`<svg xmlns="http://www.w3.org/2000/svg" width="260" height="158"><rect width="260" height="158" fill="hsl(${(i*29+147)%360},38%,81%)"/><circle cx="${i%2?58:183}" cy="52" r="25" fill="#fff4ce"/><path d="M0 132L92 53l40 34 30-18 98 63v40H0Z" fill="#32635e" opacity=".6"/><path d="M0 99L100 146l99-66 61 30v60H0Z" fill="#254e54" opacity=".8"/></svg>`;
    return new Response(svg,{headers:{'Content-Type':'image/svg+xml'}});
  });
};
exports.mock=async(op,a)=>{
  if (op==='copy'){copied=a.text;return true}
  if (op==='upload') {
    return require('../src/core.cjs').upload(a.files,a,async args=>{
      assert.equal(args[0],'media');assert.equal(args[1],'upload');
      return {uploads:[{fileName:'样例图.png',url:'https://qm.invalid/p999.png'}]};
    },()=>{throw Error('Test never writes to the real clipboard')});
  }
  if (op==='media') {
    if (a.q==='错误')throw Error('测试用授权异常');
    if (a.q==='慢速')await new Promise(ready=>setTimeout(ready,700));
    const rows=Array.from({length:68},(_,i)=>({id:String(i+1),kind:i===5?'audio':'image',
      fileName:`雨巷/场景-${String(i+1).padStart(2,'0')}.${i===5?'mp3':'png'}`,imageUrl:`https://qm.invalid/p${i+1}.${i===5?'mp3':'png'}`}))
      .filter(x=>(!a.q||x.fileName.includes(a.q))&&(!a.kind||a.kind==='all'||a.kind===x.kind));
    return {imageList:rows.slice((a.page-1)*60,a.page*60),total:rows.length,usedBytes:23000000,byteQuota:500000000};
  }
  if (op==='models')return {balance:98,models:Array.from({length:382},(_,i)=>({name:'示例模型 '+(i+1),group:i%2?'剧情':'通用',id:'sample-'+(i+1),
    channel:'样例渠道',price:i%2?'约 3~8':5,estimate:i%2?8:5,dynamic:!!(i%2)}))};
  if (op==='play') {
    assert.equal(a.card,demo);const core=require('../src/core.cjs');
    const mock=async args=>{
      if(args[0]==='wallet')return {available:98};
      if(args[0]==='models')return [{value:'sample-1',costScore:5},{value:'sample-2',billingType:'dynamic',estMaxScore:8}];
      if(args[0]==='play'){
        playCalls++;return {result:{answer:'他停了一秒。“我知道你在找什么。”',operationStatus:{chargeCredits:5,settled:true}}};
      }
      if(args[1]==='push'&&args.includes('--validate'))core.write(p.join(args[2],'.hearthroom','state.json'),{target:'trial',roleId:'9999'});
      return {};
    };
    return require('../src/testing.cjs').play(core.getCard(demo),a,mock);
  }
  if (!['init','cards','select-card','review','reports','report','mark','packet','plan','script','remove-script','inspect','quick','history'].includes(op))
    throw Error('UI test blocked a non-fixture operation: '+op);
};
exports.drive=async win=>{
  const {app}=require('electron'),wc=win.webContents;
  const ui=expr=>wc.executeJavaScript(expr);
  const pause=ms=>new Promise(resolve=>setTimeout(resolve,ms));
  async function wait(expr) {
    for(let i=0;i<90;i++){if(await ui(expr))return;await pause(70)}
    await shot('timeout');
    throw Error('UI timeout: '+expr+' / '+await ui(`document.body.innerText.slice(-480)`));
  }
  async function shot(name) {
    await ui(`new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve(true))))`);await pause(220);
    const image=await wc.capturePage();assert(!image.isEmpty());
    fs.writeFileSync(p.join(shots,name+'.png'),image.toPNG());
  }
  const selector=(act,val)=>`[data-act="${act}"]${val!=null?'[data-v="'+val+'"]':''}`;
  const tap=async s=>{
    await wait(`document.querySelector(${JSON.stringify(s)})!=null&&!document.querySelector(${JSON.stringify(s)}).disabled`);
    await ui(`document.querySelector(${JSON.stringify(s)}).click()`);
  };
  const click=async(act,val)=>{await wait('!active');await tap(selector(act,val));await wait('!active && !mediaLoading')};
  const input=(q,value,evt='input')=>ui(`(()=>{let el=document.querySelector(${JSON.stringify(q)});el.value=${JSON.stringify(value)};el.dispatchEvent(new Event('${evt}',{bubbles:true}))})()`);
  const checkLayout=async id=>{
    const widths=await ui(`[$('page').scrollWidth,$('page').clientWidth]`);
    assert(widths[0]<=widths[1]+1,`${id} overflow ${widths}`);
    assert(await ui(`$('sidebar').scrollHeight<=$('sidebar').clientHeight+2`),id+' sidebar');
  };
  try {
    await wait(`document.querySelectorAll('.turn').length===4`);
    await shot('workbench');await checkLayout('startup');
    await click('add');assert.equal(await ui('script.length'),5);await click('remove',4);
    await click('nav','log');await click('sample');await shot('editor');
    await click('review');await wait('record?.metrics?.turns===3');
    await shot('summary');
    assert.equal(await ui('record.metrics.uncanny'),2);
    await click('metric','伪人感');await click('mark-keep');await click('copy-fixes');assert(copied.includes('issues'));
    await click('jump',2);await shot('story');assert(await ui('!!document.querySelector("#round-2 mark")'));
    await click('reportTab','ai');await click('packet');assert(copied.includes('剧情因果'));
    await click('nav','reports');await click('report');assert.equal(await ui('Object.keys(record.marks).length'),1);
    await click('nav','log');await tap(selector('clear-log'));await tap('#ok');await wait('!active');
    await ui(`(()=>{const data=new DataTransfer();data.items.add(new File(['玩家：我没有答应。\\n角色：你点了点头。'],'拖放.txt'));$('log').dispatchEvent(new DragEvent('drop',{bubbles:true,cancelable:true,dataTransfer:data}))})()`);
    await wait("!active&&logTitle==='拖放'&&log.includes('你点了点头')");
    await ui(`$('log').dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',ctrlKey:true,bubbles:true}))`);
    await wait("!active&&record.meta.title==='拖放'");
    await click('nav','reports');await tap('[data-compare]');await tap('[data-compare]:not(:checked)');
    await tap(selector('compare'));await wait("document.querySelectorAll('#mc td').length===12");await shot('compare');
    await tap('#ok');await wait('!active');
    await click('nav','media');await tap('[data-media="0"]');await tap('[data-media="2"]');
    await click('next');await tap('[data-media="0"]');await click('copy-selected');
    assert.equal(copied,'https://qm.invalid/p1.png\r\nhttps://qm.invalid/p3.png\r\nhttps://qm.invalid/p61.png');
    await wait('document.querySelector(".tile img").naturalWidth>0');await shot('media');await tap(selector('picked'));await tap('[data-down="0"]');
    await input('#preview-format','json','change');await shot('links');await tap('#ok');await wait('!active');
    assert.equal(JSON.parse(copied)[0].url,'https://qm.invalid/p3.png');
    await click('clear-media');await click('images-page');assert.equal(await ui('selected.size'),8);
    await input('#search','错误');await click('search');assert(await ui('!!loadError&&selected.size===8'));
    await input('#search','慢速');await tap(selector('search'));await wait('!active&&mediaLoading');
    await tap(selector('nav','log'));await wait("!active&&tab==='log'&&!mediaLoading");assert(await ui("!!$('log')"));
    await click('nav','media');await input('#search','');await click('search');
    await click('clear-media');
    await tap('[data-media="0"]');
    await ui(`document.querySelector('[data-media="3"]').dispatchEvent(new MouseEvent('click',{bubbles:true,shiftKey:true}))`);
    assert.equal(await ui('selected.size'),4);
    await click('images-page');assert.equal(await ui('selected.size'),59);
    await tap('#pick-page');assert.equal(await ui('selected.size'),60);
    await tap('#pick-page');assert.equal(await ui('selected.size'),0);
    await input('#format','markdown','change');
    await ui('queueFiles('+JSON.stringify([p.join(root,'assets','icon.png'),p.join(local,'missing.png')])+')');
    await tap(selector('send'));await wait("$('modal').open&&$('mt').innerText.includes('上传素材')");
    await tap('#ok');await wait("$('modal').open&&$('mt').innerText.includes('上传结果')");
    await tap('#ok');await wait('!active&&!mediaLoading');
    assert.equal(copied,'![样例图](https://qm.invalid/p999.png)');
    assert.equal(await ui('files.length'),1);await click('pick-uploads');assert.equal(await ui('selected.size'),1);
    await input('#format','html','change');await click('copy-selected');assert.match(copied,/^<img src=/);
    await click('unpick',0);await click('clear-media');
    await click('nav','test');await tap('#card');await tap('#card-list button:nth-child(2)');await wait('!active');
    assert.equal(await ui('card'),demo);
    await click('sub','inspect');await click('check');await shot('inspect');await click('quick');
    assert.equal(await ui('record.quick.file'),'welcome.md');await shot('quick');await click('nav','test');
    await click('sub','play');
    await tap(selector('paste-script'));await input('#bulk','第一轮\\n第二轮'.replace('\\n','\n'));await tap('#ok');await wait('!active');
    assert.equal(await ui('script.length'),2);await click('move-down',0);assert.equal(await ui('script[0]'),'第二轮');
    await tap(selector('save'));await input('#ans','测试剧本存取');await tap('#ok');await wait('!active');
    await input('#preset','角色与剧情','change');await wait('!active&&script.length===4');
    await tap(selector('models'));await wait(`!!$('model-find')`);
    await input('#model-find','sample-2');await tap('[data-choose="sample-2"]');await input('#model-find','');
    await tap('[data-choose="sample-1"]');await shot('models');await tap('#ok');await wait('!active');
    await click('fill-budget');assert.equal(await ui('cost.budget'),'64');await shot('selected');
    await tap(selector('play'));await wait(`$('mt').innerText.includes('付费')&&$('modal').open`);await shot('confirm');
    await tap('#no');await wait('!active');assert.equal(playCalls,0);
    await tap(selector('play'));await wait(`$('modal').open`);await tap('#ok');await wait('!active');
    assert.equal(playCalls,8);assert.equal(await ui('record.summary.length'),2);await shot('joint');
    await click('model-detail',1);assert.equal(await ui('record.metrics.turns'),4);await click('parent');
    await click('nav','test');await click('sub','audit');await shot('audit-ui');
    await click('sub','play');win.setContentSize(900,620);await pause(220);
    for(const id of ['test','log','media','settings','ai-tools','sync','backups','reports']) {
      await click('nav',id);await checkLayout(id);await shot('small-'+id);
    }
    assert.deepEqual(errors,[]);
    console.log('UI passed. Offline review, evidence, marks, cross-page links, model selection, guarded mock play and responsive views.');
    const {capture}=require('../src/audit.cjs');
    const fixture='data:text/html;charset=utf-8,'+encodeURIComponent('<!doctype html><html><meta charset="utf-8"><button onclick="document.querySelector(\'textarea\').value=\'开门\'">开门</button><textarea></textarea><div style="width:530px">测试</div></html>');
    const views=await capture(fixture,shots,[[390,844],[1280,860]],['开门']);
    assert.deepEqual(views.map(v=>[v.frames[0].width,v.frames[0].height]),[[390,844],[1280,860]]);
    assert.equal(views.length,2);assert(views[0].frames[0].overflow>0);assert.equal(views[1].frames[0].overflow,0);assert.equal(views[0].actions[0].inputs[0],'开门');
    console.log('Dual viewports & click passed');app.quit();
  } catch(e) {await shot('error');console.log('UI error',e.message,await ui('document.body.innerText.slice(-390)'));throw e}
};
