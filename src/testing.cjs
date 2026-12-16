'use strict';
const {fs,p,home,read,json,write,mkdir,uid,atomic,ensure,lock,under,run,message,sha}=require('./core.cjs');
const {report}=require('./review.cjs');
const {newRun, reports, reportDir, importLog, indexReport}=require('./archives.cjs');
const {estimate}=require('./shared.js');
// Only local, already-installed models. No upload to third-party inference services.
async function aiReview(dir,model){
  ensure(/^[A-Za-z0-9._:/-]{1,120}$/.test(model),'请指定已安装的本机 Ollama 模型');const packet=read(under(dir,'AI复核.txt'));ensure(packet.length<24000,'复核材料过长，请按场景拆分或导出 AI 复核包');
  const r=await fetch('http://127.0.0.1:11434/api/generate',{method:'POST',redirect:'error',signal:AbortSignal.timeout(300000),headers:{'Content-Type':'application/json'},body:JSON.stringify({model,prompt:packet,stream:false,options:{num_ctx:32768,temperature:0.25}})});
  ensure(r.ok,'本机模型未就绪：'+r.status);const data=await r.json();ensure(data.done&&data.response,'本机模型未返回完整结果');atomic(under(dir,'剧情深评.md'),'# '+model+' · 剧情深评\n\n'+data.response);return data.response;
}
function copyDraft(from,to){
  ensure(!fs.existsSync(to),'临时目录已经存在');mkdir(to);
  const allowed=/^(card\.json|README\.md|definition\.md|welcome\.md|intro\.md|opening\.html|card\.css|lorebook\.json|rules\.json|rating\.json|variables\.json|variables\.md|assets|openings|greetings|contexts|lorebooks|worldbook|preview|alternates|example\.md|talk-example\.md)$/i;
  for(const e of fs.readdirSync(from))if(allowed.test(e)){
    const src=p.join(from,e);fs.cpSync(src,p.join(to,e),{recursive:true,filter:f=>{ensure(!fs.lstatSync(f).isSymbolicLink(),'卡片内不允许符号链接');const name=p.relative(from,f).split(p.sep).join('/');return !name.startsWith('preview/')||/^preview\/(replies|messages)\.md$/.test(name)}});
  }
  ensure(!fs.existsSync(p.join(to,'.hearthroom')),'试验卡不应带有旧绑定');
}
function balance(w){if(!w)return null;for(const v of [w.balance,w.credits,w.availableCredits,w.totalCredits,w.available,w.creditBalance,w.wallet?.balance,w.wallet?.credits,w.data?.balance])if((typeof v==='number'||typeof v==='string'&&v.trim())&&Number.isFinite(+v))return +v;return null}
function models(data){const items=Array.isArray(data)?data:data.models||data.list||data.items||data.data?.models||data.data||[];if(!Array.isArray(items))return [];
  return items.flatMap(g=>g.families?g.families.flatMap(f=>(f.variants||[]).map(m=>typeof m==='string'?m:{...m,group:g.group,family:f.family})):[g]).map(m=>{
    if(typeof m==='string')return {id:m,name:m};
    const dynamic=m.billingType==='dynamic'||(!m.costScore&&m.estMaxScore>0);
    return {id:String(m.value||m.id||m.model||m.modelId||m.slug||''),name:m.name||m.label||m.displayName||m.value||m.model||m.id,channel:m.channelLabel||m.channel||'',group:m.group||'',family:m.family||'',status:m.status?.status||'',dynamic,price:dynamic?`约 ${m.estMinScore??'?'}~${m.estMaxScore??'?'}`:m.costScore??m.price??m.cost??m.credits??m.maxCharge??null,estimate:dynamic?m.estMaxScore:(m.costScore??m.price??m.cost??m.credits??m.maxCharge)};
  }).filter(m=>m.id)
}
async function resources(call=run){const [w,m]=await Promise.all([call(['wallet']),call(['models'])]);return {balance:balance(w),models:models(m)}}
function plan(opts) {
  const list=Array.isArray(opts.models)?opts.models:[opts.model];
  ensure(list.length && list.length<=8 && list.every(x=>typeof x==='string'&&x.trim()&&!x.startsWith('-')),'请选择 1 到 8 个模型。');
  const lines=Array.isArray(opts.script)?opts.script:[];
  ensure(lines.length>=1 && lines.length<=20 && lines.every(x=>typeof x==='string'&&x.trim()&&x.length<=10000),'剧本须为 1 到 20 轮非空消息。');
  const cap=Number(opts.budget),reserve=Number(opts.reserve),floor=Number(opts.floor||0),opening=Number(opts.opening||0);
  ensure([cap,reserve,floor].every(Number.isSafeInteger)&&reserve>0&&cap>=reserve&&floor>=0,'积分须为整数。总预算至少要够一轮预留，余额下限不能为负。');
  ensure(Number.isSafeInteger(opening)&&opening>=0,'开场序号须为非负整数，0 是主开场。');
  return {models:[...new Set(list)],lines,cap,reserve,floor,opening};
}
function previewPlan(opts) {
  const {models,lines,cap,reserve,floor,opening}=plan(opts);
  const size=estimate(models.map(()=>({})),lines.length,{budget:cap,reserve,floor},null);
  return {models,turns:lines.length,requests:size.requests,opening,budget:cap,reserve,floor,
    fullProvision:size.provision,capacityByReserve:size.capacity,
    notice:'仅本地推算，没有读取账号或发送消息。实扣可能超出预留。'};
}
function jointSummary(results,expected) {
  const totals={turns:0,chars:0,style:0,uncanny:0,stall:0,protocol:0,priority:0};
  const common=new Map();
  const summary=results.map((r,i)=>{
    for (const k of Object.keys(totals)) totals[k]+=r.metrics[k]||0;
    for (const g of r.groups) {
      if (!common.has(g.name)) common.set(g.name,[]);
      common.get(g.name).push({model:r.meta.model,rounds:g.rounds});
    }
    return {index:i+1,model:r.meta.model,...r.metrics,expected,complete:r.metrics.turns===expected,
      cost:r.rows.reduce((a,row)=>a+(row.cost??0),0),pending:r.rows.some(row=>row.cost==null)};
  });
  const shared=[...common.entries()].filter(([,models])=>models.length>=2).map(([name,models])=>({
    name,models,rounds:[...new Set(models.flatMap(row=>row.rounds))].filter(n=>models.filter(row=>row.rounds.includes(n)).length>=2)
  }));
  return {summary,metrics:totals,shared};
}
async function play(c,opts,call=run,progress=()=>{},cancelled=()=>false) {
  const {models:list,lines,cap,reserve,floor,opening}=plan(opts);
  ensure(opts.yes===true&&opts.spend===true&&opts.trial===true,'需要明确同意新建私有试验卡、上传副本及消耗积分。');
  const words=require('./review.cjs').watchList(opts.words);
  const unlock=lock('paid-test');
  try {
    ensure(!json(p.join(home,'interactive.json'))?.active,'有逐轮测试尚未结束，请先用 qm.cmd test stop 归档。');
    const total=list.length*lines.length;
    const notify=(text,done=0,cost=0)=>progress({text,done,total,cost});
    notify('核对实时余额与所选模型');
    const info=await resources(call);
    ensure(info.balance!==null&&info.balance>=floor+reserve,'余额不足或无法确认余额，未开始。');
    ensure(list.every(x=>info.models.some(m=>m.id===x)),'模型已变更，请刷新模型列表。');
    ensure(list.every(x=>!(info.models.find(m=>m.id===x).estimate>reserve)),'所选模型单价或估算上界高于单轮预留，未开始。');
    if (cancelled()) throw Error('已取消，尚未上传。');
    const dir=newRun(c),src=p.join(dir,'trial'),journal=p.join(dir,'progress.json');
    notify('本地检查与试验副本预检');
    copyDraft(c.dir,src);
    await call(['card','check',src]);
    if (cancelled()) throw Error('已取消，尚未上传。');
    const dry=await call(['card','push',src,'--dry-run']);
    ensure(!dry.roleId&&dry.target!=='owned','试验目标异常，已停止。');
    if (cancelled()) throw Error('已取消，尚未上传。');
    notify('上传私有试验副本并校验');
    await call(['card','push',src,'--validate'],240000);
    const stateFile=p.join(src,'.hearthroom','state.json');
    const state=json(stateFile);
    ensure(state?.target==='trial'&&state.roleId&&String(state.roleId)!==String(c.id),'未能确认独立试验卡，未发消息。');
    const log=[],results=[];
    let cost=0,stop='',uncertain=false;
    outer:for (const model of list) {
      const turns=[],sub=mkdir(p.join(dir,'model-'+(results.length+1)));
      for (const [index,user] of lines.entries()) {
        if (cancelled()) {stop='用户停止';break outer}
        if (cost+reserve>cap) {stop='剩余预算不足单轮预留';break outer}
        let before;
        try {before=balance(await call(['wallet']))} catch(e) {stop=message(e);break outer}
        if (before===null||before<floor+reserve) {stop='余额不足或无法读取';break outer}
        if (cancelled()) {stop='用户停止';break outer}
        const current=json(stateFile);
        if (current?.target!=='trial'||String(current?.roleId)!==String(state.roleId)) {stop='试验卡绑定已变更';break outer}
        const args=['play',src,'--model',model,'--agent','off',...(index===0?['--new-session','--greeting',String(opening)]:[]),...(opts.recall?['--debug-recall']:[]),'--allow-spend','--message='+user];
        const entry={model,n:index+1,before,status:'请求中'};
        log.push(entry);write(journal,log);
        notify(`${model} · 第 ${index+1}/${lines.length} 轮 · 等待回复`,log.length-1,cost);
        try {
          const raw=await call(args,300000);
          const r=raw.result||raw;
          const bill=r.operationStatus||r.billing||r.usage?.billing||r.operation?.billing||r;
          const value=bill.chargeCredits??r.chargeCredits;
          const known=(bill.settled??r.settled)===true && (typeof value==='number'||typeof value==='string'&&value.trim()!=='') && Number.isFinite(+value) && +value>=0;
          const {thinking,...evidence}=r;
          write(p.join(sub,`turn-${index+1}.json`),{result:evidence});
          if (known) cost+=+value;
          Object.assign(entry,{status:known?'已结算':'待核账',charge:known?+value:null});
          const answer=r.answer||r.content||'';
          turns.push({user,answer,cost:entry.charge,model,finish:r.finishReason||''});
          const result=report(sub,turns,{title:c.name,source:'私有试验卡',model,words,
            billing:'本模型累计已确认 '+turns.reduce((s,t)=>s+(t.cost||0),0)+' 积分'});
          if (!index) results.push(result);else results[results.length-1]=result;
          notify(`${model} · 第 ${index+1} 轮已评测 · 核对账单`,log.length,cost);
          if (!known) {uncertain=true;stop='账单未确认';break outer}
          entry.after=balance(await call(['wallet']));
          if (entry.after===null||entry.after<floor) {stop='余额待核或低于下限';uncertain=entry.after===null;break outer}
          const debit=Math.max(0,before-entry.after);
          if (debit>+value) {entry.additional=debit-Number(value);stop='余额变化超过单轮账单，请核对其他扣费';uncertain=true;break outer}
          if (+value>reserve) {stop='实扣超出预留，停止后续请求';break outer}
          if (!answer||/length|incomplete|interrupt|limit|error/i.test(r.finishReason)) {stop='空回复或中断';break outer}
        } catch(e) {entry.status='结果待核';stop=message(e);uncertain=true;break outer}
        finally {write(journal,log)}
      }
    }
    const joint=jointSummary(results,lines.length);
    const md=`# ${c.name} · 综合测试报告\n\n试验卡 ${state.roleId}，已确认扣费 ${cost} 积分${uncertain?'，有待核账轮次':''}。${stop||'剧本完成'}\n\n|模型|轮次|八股|伪人感|协议|推进|\n|---|---:|---:|---:|---:|---:|\n`+
      joint.summary.map(r=>`|${r.model}|${r.turns}/${lines.length}|${r.style}|${r.uncanny}|${r.protocol}|${r.stall}|`).join('\n')+
      '\n\n跨模型共现，建议复核：'+(joint.shared.map(g=>g.name).join('、')||'未发现或样本不足')+'\n\n'+results.map(r=>r.md).join('\n\n');
    const plot=results.map(r=>'## '+r.meta.model+'\n\n'+r.plot).join('\n\n');
    const result={meta:{title:c.name,source:'自动测卡',createdAt:new Date().toISOString(),trialId:String(state.roleId),version:2},
      ...joint,stop,uncertain,cost,dir,md,plot,plan:{models:list,script:lines,budget:cap,reserve,floor,opening,requests:total},log};
    atomic(p.join(dir,'测卡总结.md'),md);
    atomic(p.join(dir,'剧情总结.md'),plot);
    atomic(p.join(dir,'AI复核.txt'),results.map(r=>r.meta.model+'\n'+read(p.join(r.dir,'AI复核.txt'))).join('\n'));
    write(p.join(dir,'report.json'),result);
    return indexReport(result);
  } finally {unlock()}
}
module.exports={newRun,reports,reportDir,importLog,aiReview,copyDraft,resources,balance,models,plan,previewPlan,jointSummary,play};
