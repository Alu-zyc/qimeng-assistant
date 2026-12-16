#!/usr/bin/env node
'use strict';
const {parseArgs}=require('node:util');
const {ensure,p,read,message}=require('./core.cjs');
const {perform}=require('./service.cjs');
const {parseScript,decodeText}=require('./shared.js');
const readInput=path=>decodeText(require('node:fs').readFileSync(path));
const stdin=()=>readInput(0);
async function main(argv){
  const options={};for(const s of ['folder','model','budget','reserve','floor','script','opening','click','stamp','keys','snapshot','card','page','q','from','to','id','ids','kind','limit','format','words','title','model-index'])options[s]={type:'string'};
  for(const s of ['help','yes','json','detail','no-copy','allow-spend','trial','recall','prune','show','compact','single','stdin'])options[s]={type:'boolean'};
  for(const key of ['replay','modelIndex','max-turns','max-points','text'])options[key]={type:'string'};
  for(const key of ['screenshot','from-input','cleanup'])options[key]={type:'boolean'};
  const {positionals:args,values:v}=parseArgs({args:argv,options,allowPositionals:true});let op=args.shift();if(op==='test'||op==='storage')op=args.shift();
  if(!op||v.help||op==='help')return {name:'绮梦助手',version:require('../package.json').version,commands:['cards | status | cloud | models','test quick CARD [--compact] | test inspect CARD | check CARD | validate CARD | render CARD [--opening N]','test templates | test plan --script FILE --model ID[,ID] --budget N --reserve N','storage links [--q NAME] [--page N] [--kind image] [--ids ID,ID] [--format url|markdown|html|json]','review FILE | review --stdin [--card CARD] [--single] [--compact] [--words 词,词] [--title NAME]','report RUN [--card CARD] [--model-index 1] [--compact]','brief RUN [--card CARD] [--model-index 1]','diff CARD | backup CARD | history CARD','push|pull CARD --stamp DIGEST --keys JSON_LIST --yes','upload FILE... [--folder NAME] --yes [--no-copy]','storage list | storage mkdir FOLDER | move --from A --to B [--yes] | delete --id ID --yes','test audit CARD [--click 按钮1,按钮2] [--show] [--replay RUN]','test run CARD --script FILE --model ID[,ID] --budget N --reserve N --trial --allow-spend --yes','test start CARD --model ID --max-turns N --budget N --reserve N --trial --yes','test state [--screenshot] | test click --text LABEL | test send MESSAGE --allow-spend --yes | test stop','review FILE [--card CARD] | reports [--card CARD] | packet RUN [--card CARD]']};
  op=({list:'media',run:'play',info:'media',summary:'review'})[op]||op;
  const a={...v,copy:!v['no-copy'],spend:v['allow-spend'],clicks:v.click?.split(',').filter(Boolean),keys:v.keys?JSON.parse(v.keys):undefined};
  a.budget??=v['max-points'];a.modelIndex??=v['model-index'];
  if(v.stdin)ensure(['review','plan','play'].includes(op),'--stdin 仅用于 review、test plan 或 test run。');
  if(['start','state','send','click','stop'].includes(op)){
    const {interactive,previewStep}=require('./interactive.cjs');
    if(op==='click'||op==='state'&&a.screenshot){
      if(op==='click')ensure(!!a.text,'请提供 --text 按钮文字');
      return previewStep(a.text,async ({card,clicks,turns})=>{
        const {report}=require('./review.cjs'),{newRun}=require('./testing.cjs');const replay=[];
        if(turns.length){const dir=newRun({dir:card});report(dir,turns,{title:'测试回放'});replay.push('--replay',p.basename(dir))}
        return main(['audit',card,'--click',clicks.join(','),...replay])
      });
    }
    if(op==='start')a.card=args.shift();if(op==='send')a.text??=args.shift();
    return interactive(op,a.card?require('./core.cjs').getCard(a.card):null,a);
  }
  if(['pull','push','backup','history','diff','quick','inspect','check','validate','render','audit','play','bind','history-chat'].includes(op))a.card=args.shift();
  if(op==='play'||op==='plan'){
    ensure(Boolean(v.script)!==Boolean(v.stdin),'请提供 --script 文件或 --stdin 之一。');
    a.models=v.model?.split(/[,，]/).map(s=>s.trim());
    a.script=parseScript(v.stdin?stdin():readInput(v.script));
  }
  if(op==='upload')a.files=args;if(op==='review'){
    ensure(v.stdin?args.length===0:args.length===1,'需要一个聊天记录文件，或用 --stdin 传入 UTF-8 文本。');
    a.text=v.stdin?stdin():readInput(args[0]);
  }if(op==='mkdir')a.folder=args[0];if(['packet','report','brief','ai'].includes(op))a.id=args[0];
  if(op==='audit'&&!process.versions.electron){const exe=require('fs').existsSync(p.resolve(__dirname,'../qm.cmd'))?p.resolve(__dirname,'../dist/绮梦助手-win32-x64/绮梦助手.exe'):p.resolve(__dirname,'../../../绮梦助手.exe');ensure(require('fs').existsSync(exe),'请使用打包版 qm.cmd 运行双端巡检');return new Promise((ok,fail)=>require('child_process').execFile(exe,['--qm-audit',...argv],{windowsHide:true,maxBuffer:32e6,timeout:150000},(e,out,err)=>{try{const d=JSON.parse(out);if(d.error)fail(new Error(d.error));else ok(d)}catch{fail(new Error(err||'巡检进程没有返回结果'))}}))}
  ensure(!['roots','restore-local','script','login','resume','remove-script','select-card','mark'].includes(op),'请在桌面应用中操作');return perform(op,a);
}
if(require.main===module)main(process.argv.slice(2)).then(data=>{console.log(JSON.stringify(data,null,2));if(data?.ok===false||data?.uncertain||data?.checkFailed)process.exitCode=2}).catch(e=>{console.error(JSON.stringify({error:message(e)}));process.exitCode=1});
module.exports={main};
