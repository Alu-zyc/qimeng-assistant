'use strict';
const {BrowserWindow,session}=require('electron');
const {spawn}=require('node:child_process');
const {fs,p,uid,bin,ensure,atomic,write,read,message}=require('./core.cjs');
const {newRun}=require('./testing.cjs');
const sleep=ms=>new Promise(ok=>setTimeout(ok,ms));
function shellURL(child){return new Promise((ok,fail)=>{
  let buf='',err='';const timer=setTimeout(()=>fail(new Error('载入官方预览壳超时，请检查网络或 CLI 缓存')),45000);
  child.stdout.setEncoding('utf8');child.stdout.on('data',b=>{buf+=b;let obj;try{obj=JSON.parse(buf.trim())}catch{return}
    clearTimeout(timer);
    if(!/^http:\/\/(?:localhost|127\.0\.0\.1):\d+(?:\/|$)/.test(obj.url))return fail(new Error('CLI 未返回本机预览地址'));
    const url=new URL(obj.url);url.searchParams.set('bare','1');ok({url:url.href,source:obj.shellSource||'未知'})
  });
  child.stderr.on('data',b=>{err+=b.toString()});child.on('error',e=>{clearTimeout(timer);fail(e)});child.on('exit',()=>{clearTimeout(timer);fail(new Error((err||buf).slice(0,450)||'预览进程提前退出'))});
})}
function inspector(label){
  const visible=x=>x.getClientRects().length&&getComputedStyle(x).visibility!=='hidden';
  const els=[...document.querySelectorAll('button,a,[role=button],input[type=button],summary,[tabindex="0"]')].filter(visible);
  const name=x=>(x.innerText||x.getAttribute('aria-label')||x.title||x.value||'').trim().slice(0,90);
  if(label){const btn=els.find(x=>name(x)===label);if(btn){btn.click();return true}return false}
  const doc=document.documentElement;
  return {width:innerWidth,height:innerHeight,overflow:Math.max(0,doc.scrollWidth-doc.clientWidth),buttons:els.map(name).filter(Boolean).slice(0,90),text:document.body?.innerText?.trim().slice(0,800),inputs:[...document.querySelectorAll('textarea,input[type=text],[contenteditable=true]')].map(x=>x.value||x.innerText||'').slice(0,8),broken:[...document.images].filter(x=>x.complete&&!x.naturalWidth).map(x=>(x.currentSrc||x.src).slice(0,240)),pending:[...document.images].filter(x=>!x.complete).length,fonts:document.fonts.status};
}
async function capture(url,dir,sizes,clicks=[],show=false,replay=[]){
  const results=[];
  for(const [width,height] of sizes){const part=session.fromPartition('qm-audit-'+uid());part.setPermissionRequestHandler((w,p,cb)=>cb(false));part.setPermissionCheckHandler(()=>false);
    const win=new BrowserWindow({show:false,useContentSize:true,width,height,frame:false,backgroundColor:'#ffffff',webPreferences:{session:part,sandbox:true,contextIsolation:true,nodeIntegration:false,backgroundThrottling:false}});
    const wc=win.webContents,errors=[],degraded=[],failed=[],actions=[];wc.setWindowOpenHandler(()=>({action:'deny'}));wc.on('will-navigate',e=>e.preventDefault());part.on('will-download',e=>e.preventDefault());
    wc.on('console-message',event=>{if(event.level==='error')errors.push(String(event.message).slice(0,280))});
    part.webRequest.onCompleted(d=>{if(d.resourceType==='image'&&/\.webp(?:\?|$)/i.test(d.url)&&Object.entries(d.responseHeaders||{}).some(([k,v])=>k.toLowerCase()==='content-type'&&String(v).includes('jpeg')))degraded.push(d.url.slice(0,220))});
    part.webRequest.onErrorOccurred(d=>{if(d.resourceType!=='other')failed.push({resource:d.resourceType,error:d.error,url:d.url.slice(0,180)})});
    const exec=async(label='')=>{const arr=[];for(const f of [...wc.mainFrame.framesInSubtree].reverse()){try{const v=await f.executeJavaScript(`(${inspector.toString()})(${JSON.stringify(label)})`);if(label&&v)return true;arr.push(v)}catch(e){errors.push(message(e))}}return label?false:arr};
    try{
      // Windows can round the content area by a pixel at non-default DPI.
      let requestW=width,requestH=height;
      win.setContentSize(requestW,requestH);
      if(show)win.showInactive();
      const [initialW,initialH]=win.getContentSize();
      if(initialW!==width||initialH!==height){
        requestW+=width-initialW;requestH+=height-initialH;
        win.setContentSize(requestW,requestH);
      }
      await wc.loadURL(url);await sleep(2200);
      for(let attempt=0;attempt<3;attempt++){
        const [actualW,actualH]=await wc.executeJavaScript('[innerWidth,innerHeight]');
        if(actualW===width&&actualH===height)break;
        ensure(attempt<2&&Math.abs(width-actualW)<=3&&Math.abs(height-actualH)<=3,
          `实际视口为 ${actualW}×${actualH}，无法校准至 ${width}×${height}`);
        requestW+=width-actualW;requestH+=height-actualH;
        win.setContentSize(requestW,requestH);await sleep(320);
      }
      const shot=async suffix=>{const image=await wc.capturePage();ensure(!image.isEmpty(),'截图为空');const file=`${width}x${height}${suffix}.png`;atomic(p.join(dir,file),image.toPNG());return file};
      if(url.startsWith('http:')){
        const dimension=await wc.executeJavaScript(`(()=>{const a=document.querySelector('#frame');return a?[a.clientWidth,a.clientHeight]:[]})()`);
        ensure(dimension[0]===width&&dimension[1]===height,`预览框实际尺寸 ${dimension.join('×')}，不符合指定尺寸`);
        for(const m of replay){await wc.executeJavaScript(`window.__preview.addUser(${JSON.stringify(m.user)});window.__preview.add(${JSON.stringify(m.answer)})`);await sleep(180)}
        if(replay.length)await sleep(700);
      }
      const frames=await exec();const screenshot=await shot('');for(const label of clicks){const hit=await exec(label);await sleep(420);actions.push({label,hit,inputs:(await exec()).flatMap(f=>f.inputs),screenshot:await shot('-'+(actions.length+1))})}
      const shellWarnings=[],issues=[];
      for(const err of new Set(errors)){
        if(/http:\/\/127\.0\.0\.1:\d+\/sandbox\/sandbox-zh\.js/.test(err))shellWarnings.push(err);else issues.push(err)
      }
      results.push({width,height,screenshot,frames,actions,shellWarnings,errors:issues.slice(0,25),degraded,failed:failed.slice(0,40)});
    }finally{win.destroy();await part.closeAllConnections()}
  }return results;
}
async function audit(c,opts={}){
  const dir=newRun(c),child=spawn(bin,['card','preview',c.dir,'--port','0','--json'],{windowsHide:true,stdio:['ignore','pipe','pipe']});
  try{
    const {url,source}=await shellURL(child);let turns=[];
    if(opts.replay){const root=require('./testing.cjs').reportDir(c,opts.replay);const f=p.join(root,opts.modelIndex?`model-${Number(opts.modelIndex)}`:'','turns.json');turns=require('./review.cjs').turnsOf(read(f))}
    const results=await capture(url,dir,[[390,844],[1280,860]],opts.clicks||[],opts.show,turns);
    const md='# '+c.name+' · 双端巡检\n\n官方预览壳，本地模拟宿主，不代表线上账号或实体手机。\n\n'+results.map(r=>`## ${r.width} × ${r.height}\n\n脚本错误 ${r.errors.length}，破图 ${r.frames.flatMap(x=>x.broken).length}，网络失败 ${r.failed.length}，WebP 降级 ${r.degraded.length}，最大横向溢出 ${Math.max(0,...r.frames.map(x=>x.overflow))} px。\n\n![截图](${r.screenshot})\n\n`+r.errors.join('\n')+'\n\n'+r.actions.map(a=>`点击「${a.label}」${a.hit?'已执行':'未命中'}，输入长度 ${a.inputs.map(x=>x.length).join('/')}\n\n![点击后](${a.screenshot})`).join('\n')).join('\n\n');
    const warnings=[...new Set(results.flatMap(v=>v.shellWarnings))];
    const data={meta:{title:c.name,source:'双端巡检'},dir,md:`预览来源：${source} · 回放 ${turns.length} 轮\n\n`+md+(warnings.length?'\n\n## 预览壳告警（单独记录）\n\n'+warnings.join('\n'):''),results};atomic(p.join(dir,'测卡总结.md'),data.md);write(p.join(dir,'report.json'),data);return data;
  }finally{if(child.pid&&child.exitCode===null)child.kill()}
}
module.exports={audit,capture};
