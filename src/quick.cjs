'use strict';
const {fs,p,run,read,write,atomic,under,message}=require('./core.cjs');
const {newRun,indexReport}=require('./archives.cjs');
const {inspect}=require('./inspect.cjs');
const {report,turnsOf,watchList,compact,clean}=require('./review.cjs');

// Only inspect text that the author already has. Never pretend a sample is a new model response.
function localInput(c) {
  for(const file of ['preview/replies.md','welcome.md']){
    const path=under(c.dir,file);
    if(!fs.existsSync(path))continue;
    const text=read(path).trim();
    if(!text||!clean(text))continue;
    if(file==='welcome.md') return {file,turns:[{answer:text}]};
    let turns;
    if(/^##[ \t]+/m.test(text)) {
      turns=text.split(/^##[ \t]+[^\n]*\r?\n/gm).slice(1).filter(x=>x.trim()).map(answer=>({answer:answer.trim()}));
    } else if (/^(玩家|角色|助手|user|assistant|AI)\s*[:：]/mi.test(text)) {
      turns=turnsOf(text);
    } else turns=text.split(/\r?\n\s*\r?\n/).filter(x=>x.trim()).map(answer=>({answer}));
    turns=turns.filter(x=>clean(x.answer));
    if(turns.length)return {file,path,turns};
  }
  return {file:'',turns:[]};
}
function replaySummary(info) {
  if(!info?.replies)return '';
  return `CLI 检查了 ${info.replies} 段样本，${info.withBlock||0} 段包含状态块，缺少闭合 ${info.missingClose||0} 处。状态块开销约 ${Math.round(1000*(info.overhead||0))/10}%${info.overThreshold?'，高于 CLI 使用的阈值':''}。`;
}
async function quick(c,a={},call=run) {
  const words=watchList(a.words);
  const {file,path,turns}=localInput(c);
  let inspection;
  try {
    const {findings,counts,changed,raw,ok}=await inspect(c,call,path);
    inspection={ok,counts,findings,changed,replay:raw.check.replay};
  } catch(e) {
    inspection={ok:false,counts:{error:0,warning:1,info:0},findings:[{where:'Hearthroom CLI',title:'未能完成本地检查',raw:message(e),level:'warning'}]};
  }
  const source=file==='welcome.md'?'只评测主开场 welcome.md':file?'评测已有的预览回复 '+file:'未找到非空的预览回复或主开场，仅运行文件体检';
  const note=source+'，未调用模型或上传素材。';
  const meta={title:c.name,source:'本地快测',version:2,words,createdAt:new Date().toISOString()};
  const dir=newRun(c);
  const data=turns.length?report(dir,turns,meta):{meta,dir,md:'',metrics:{turns:0}};
  const protocol=replaySummary(inspection.replay);
  const findings=inspection.findings.map(x=>`- ${x.where} · ${x.title}${x.raw&&x.raw!==x.title?'　'+x.raw:''}`);
  const summary=`# ${c.name} · 本地快测\n\n${note}\n\n${protocol}\n\n## 文件检查\n\n${findings.join('\n')||'检查完成，没有发现需要处理的项。'}\n\n`;
  const result={...data,quick:{...inspection,file,note,protocol},ok:inspection.ok,md:summary+data.md};
  atomic(p.join(dir,'测卡总结.md'),result.md);write(p.join(dir,'report.json'),result);indexReport(result);
  return a.compact?{...compact(result),quick:result.quick,ok:result.ok}:result;
}
module.exports={quick,localInput,replaySummary};
