'use strict';
const {fs,p,home,json,write,mkdir,uid,under,ensure,read,sha}=require('./core.cjs');
const {turnsOf,watchList,report,compact}=require('./review.cjs');
const {advice}=require('./style.cjs');
const runId=/^run_\d{14}-[a-f\d]{8}$/;
function root(c) {return under(c?.dir||home,'测试报告')}
function newRun(c) {return mkdir(under(root(c),'run_'+uid()))}
function indexEntry(result) {
  const {meta,metrics,summary,cost,stop,uncertain}=result;
  return {title:meta.title,model:meta.model,source:meta.source,createdAt:meta.createdAt,
    metrics,models:summary?.map(x=>x.model),cost,stop,uncertain};
}
function indexReport(result) {
  write(under(result.dir,'index.json'),indexEntry(result));
  return result;
}
function reports(c) {
  const folder=root(c);
  if (!fs.existsSync(folder)) return [];
  return fs.readdirSync(folder).filter(x=>runId.test(x)).sort().reverse().flatMap(id=>{
    try {
      const dir=under(folder,id);
      const entry=json(under(dir,'index.json'))||indexEntry(json(under(dir,'report.json')));
      return [{...entry,dir,id}];
    } catch {return []}
  }).sort((a,b)=>(b.createdAt||b.id).replace(/\D/g,'').slice(0,14).localeCompare((a.createdAt||a.id).replace(/\D/g,'').slice(0,14)));
}
function reportDir(c,id,modelIndex) {
  ensure(typeof id==='string' && runId.test(id),'报告编号无效。');
  let dir=under(root(c),id);
  if (modelIndex!==undefined && modelIndex!==null && modelIndex!=='') {
    ensure(/^[1-8]$/.test(String(modelIndex)),'模型序号无效。');
    dir=under(dir,'model-'+modelIndex);
  }
  ensure(fs.existsSync(under(dir,'report.json')),'找不到这份报告，请检查当前角色卡。');
  return dir;
}
function importLog(c,text,options={}) {
  const title=String(options.title||'').trim().slice(0,90)||c?.name||'离线记录';
  const words=watchList(options.words);
  const turns=turnsOf(text);
  return indexReport(report(newRun(c),turns,{title,source:options.source||'导入记录',words}));
}
function readReport(c,id,modelIndex) {
  const dir=reportDir(c,id,modelIndex),data=json(under(dir,'report.json'));
  const aiFile=under(dir,'剧情深评.md');
  // Older archives kept only extracts. Reattach the original text on read.
  if (Array.isArray(data.rows) && data.rows.length && data.rows[0].body===undefined) {
    const turns=json(under(dir,'turns.json'),[]);
    data.rows=data.rows.map((row,i)=>({...row,body:require('./review.cjs').clean(turns[i]?.answer||row.summary)}));
  }
  if (data.hits) data.hits=data.hits.map((h,i)=>({
    ...advice(h.label),id:sha(JSON.stringify([i,h.n,h.type,h.label,h.quote])).slice(0,16),...h
  }));
  return {...data,id,modelIndex: Number(modelIndex)||undefined,dir,ai:fs.existsSync(aiFile)?read(aiFile):'',
    marks:json(under(dir,'复核标记.json'),{})};
}
function mark(c,opts) {
  const r=readReport(c,opts.id,opts.modelIndex);
  const values=['keep','skip',''];
  ensure(values.includes(opts.value)&&r.hits?.some(x=>x.id===opts.hit),'没有找到这条线索。');
  const marks=r.marks;
  if (opts.value) marks[opts.hit]=opts.value;
  else delete marks[opts.hit];
  write(under(r.dir,'复核标记.json'),marks);
  return marks;
}
function brief(c,id,modelIndex) {
  const r=readReport(c,id,modelIndex);
  return {...compact(r),modelIndex:r.modelIndex,id,marks:r.marks,quick:r.quick};
}
module.exports={newRun,reports,reportDir,importLog,readReport,mark,indexReport,brief};
