'use strict';
const {p,fs,home,run,ensure,under,json,write,lock,message,atomic,validId}=require('./core.cjs');
const {resources,copyDraft,newRun,balance,plan}=require('./testing.cjs');
const {report}=require('./review.cjs');
const sessionFile=p.join(home,'interactive.json');
function session(){const s=json(sessionFile);ensure(s?.active,'没有进行中的逐轮测试');return s}
function compact(s){return {card:s.name,trialId:s.id,model:s.model,turns:s.turns.length,maxTurns:s.limit,spent:s.cost,budget:s.cap,blocked:s.blocked||'',active:s.active,dir:s.dir,last:s.turns.at(-1),input:s.input||''}}
async function interactive(op,c,a,call=run){
  const unlock=lock('paid-test');try{
    if(op==='start'){
      ensure(c&&a.trial===true&&a.yes===true,'需指定卡片并明确同意上传私有试验副本 --trial --yes');
      ensure(!json(sessionFile)?.active,'已有测试，请先 test stop');
      const {cap,reserve,floor,opening}=plan({...a,script:['start']});const limit=Number(a['max-turns']||5);ensure(Number.isSafeInteger(limit)&&limit>0&&limit<=30,'轮数须为 1 到 30');
      const info=await resources(call);const model=info.models.find(m=>m.id===a.model);ensure(model&&!(model.estimate>reserve)&&info.balance!==null&&info.balance>=floor+reserve,'模型、预留或余额未通过检查');
      const dir=newRun(c),draft=p.join(dir,'trial');copyDraft(c.dir,draft);
      await call(['card','check',draft]);const dry=await call(['card','push',draft,'--dry-run']);ensure(!dry.roleId&&dry.target!=='owned','试验目标异常');
      await call(['card','push',draft,'--validate'],240000);const state=json(p.join(draft,'.hearthroom/state.json'));
      ensure(state?.target==='trial'&&state.roleId&&String(state.roleId)!==String(c.id),'并非独立试验卡');
      const s={active:true,name:c.name,card:c.dir,id:state.roleId,dir,model:a.model,opening:String(opening),recall:!!a.recall,cap,reserve,floor,limit,turns:[],cost:0,clicks:[]};write(sessionFile,s);return compact(s);
    }
    const s=session();if(c)ensure(c.dir===s.card,'当前测试对象不一致');
    if(op==='state')return compact(s);
    if(op==='stop'){
      s.active=false;s.input='';s.clicks=[];
      if(s.turns.length)report(s.dir,s.turns,{title:s.name,model:s.model,source:'逐轮测试',billing:`已确认 ${s.cost} 积分`,stop:s.blocked});
      write(p.join(s.dir,'session.json'),compact(s));write(sessionFile,{active:false});return compact(s);
    }
    ensure(op==='send'&&a.spend===true&&a.yes===true,'发送需 --allow-spend --yes');
    const user=a['from-input']?s.input:a.text;ensure(typeof user==='string'&&user.trim()&&user.length<=10000,'测试消息为空或过长');
    ensure(!s.blocked&&s.turns.length<s.limit&&s.cost+s.reserve<=s.cap,s.blocked||'已达到轮数或预算上限');
    const draft=under(s.dir,'trial'),st=json(under(draft,'.hearthroom/state.json'));
    ensure(st?.target==='trial'&&String(st.roleId)===String(s.id),'试验卡绑定已变更');
    const before=balance(await call(['wallet']));ensure(before!==null&&before>=s.floor+s.reserve,'余额不足');
    s.blocked='该轮结果待核对，请勿重发';write(sessionFile,s);
    const args=['play',draft,'--model',s.model,'--agent','off',...(s.turns.length?[]:['--new-session','--greeting',s.opening]),...(s.recall?['--debug-recall']:[]),'--allow-spend','--message='+user];
    const raw=await call(args,300000),{thinking,...result}=raw.result||raw;write(p.join(s.dir,'turn-'+(s.turns.length+1)+'.json'),{result});
    const bill=result.operationStatus||result.billing||result;const charged=bill.chargeCredits;
    const known=bill.settled===true&&Number.isFinite(charged)&&charged>=0;
    const after=await call(['wallet']).then(balance,()=>null);if(known)s.cost+=charged;
    s.turns.push({user,answer:result.answer||'',cost:known?charged:null,finish:result.finishReason,model:s.model,before,after});s.input='';s.clicks=[];
    if(known&&after!==null&&before-after<=charged&&charged<=s.reserve&&after>=s.floor&&result.answer&&!/length|incomplete|interrupt|limit|error/i.test(result.finishReason))s.blocked='';
    write(sessionFile,s);const res=report(s.dir,s.turns,{title:s.name,model:s.model,source:'逐轮测试',billing:`已确认 ${s.cost} 积分`,stop:s.blocked});return {...compact(s),metrics:res.metrics,hits:res.hits.filter(h=>h.n===s.turns.length)};
  }finally{unlock()}
}
async function previewStep(label,preview){
  const unlock=lock('paid-test');try{
    const s=session();if(label){ensure(label.length<=100&&s.clicks.length<16,'本轮最多 16 次点击');s.clicks.push(label)}
    const result=await preview({card:p.join(s.dir,'trial'),clicks:s.clicks,turns:s.turns});
    const mobile=result.results[0],last=mobile.actions.at(-1);if(label)ensure(last?.hit,'预览未找到此按钮');
    const fields=(last?.inputs||[]).filter(Boolean);s.input=fields.length===1?fields[0]:'';write(sessionFile,s);
    return {...compact(s),shots:result.dir,views:result.results.map(v=>({width:v.width,buttons:v.frames.flatMap(f=>f.buttons),actions:v.actions,errors:v.errors}))};
  }finally{unlock()}
}
module.exports={interactive,previewStep};
