'use strict';
const {run,ensure}=require('./core.cjs');
const {library,formatLinks}=require('./shared.js');
const explanations=[
  [/no .?uiRole/i,'没有声明界面角色，CLI 会按辅助界面检查。关闭显示规则后正文也应可读。'],
  [/no preset category|play-style tag/i,'公开发布前需要至少一个平台预设分类或玩法标签。'],
  [/no rating\.json|content rating/i,'提交审核前需要补充分级信息。'],
  [/opening message is empty/i,'开场白为空，请补充玩家第一次看到的内容。'],
  [/definition is empty/i,'人设为空，请补充角色设定和互动边界。'],
  [/empty[- ]match|matches (?:the )?empty/i,'正则可能匹配空字符串，检查表达式的边界和可选分组。'],
  [/invalid.*pattern|invalid.*regex|unterminated|regular expression/i,'正则表达式无效，请检查括号、转义与标志位。'],
  [/duplicate.*id/i,'条目 ID 重复，请给各条目分配独立 ID。'],
  [/missing asset|asset.*not found|does not exist/i,'引用的素材未找到，核对 assets 下的路径和扩展名。'],
  [/marker|never written/i,'检查显示规则依赖的标记是否在开场或输出约定中出现。'],
  [/exceeds|too large|larger than/i,'内容超出建议或允许的大小，请对照原始提示拆分。']
];
function finding(item) {
  const raw=String(item?.msg||item?.message||item);
  const parts=raw.match(/^([^\n:]+\.(?:json|md|css|html)):\s*(.*)$/i);
  const where=String(item?.where||parts?.[1]||'角色卡');
  const detail=parts?.[2]||raw;
  const level=({error:'error',warning:'warning',warn:'warning',info:'info'})[item?.level]||'warning';
  const title=explanations.find(([re])=>re.test(detail))?.[1]||detail;
  return {level,where,title,raw};
}
async function inspect(c,call=run,replay) {
  const [check,status]=await Promise.all([
    call(['card','check',c.dir,...(replay?['--replay',replay]:[])],90000,{keepFindings:true}),
    call(['card','status',c.dir]).catch(e=>({unavailable:e.message}))
  ]);
  const findings=[...(check.findings||[]),...(status.local||[])].map(finding);
  for (const item of status.missingAssets||[]) findings.push(finding({where:'assets',level:'error',msg:'Missing asset: '+(item.path||item.name||item)}));
  if (status.unavailable) findings.push({where:'card status',level:'warning',title:'未取得本地变动列表',raw:status.unavailable});
  const counts={error:0,warning:0,info:0};
  for (const issue of findings) counts[issue.level]++;
  findings.sort((a,b)=>['error','warning','info'].indexOf(a.level)-['error','warning','info'].indexOf(b.level));
  return {ok:!counts.error&&!check.checkFailed,findings,counts,changed:status.changedSections||[],raw:{check,status}};
}
function mediaArgs(a={}) {
  const page=Number(a.page??1),limit=Number(a.limit??60);
  ensure(Number.isSafeInteger(page)&&page>=1&&Number.isSafeInteger(limit)&&limit>=1&&limit<=100,'页码从 1 起，每页 1 到 100 项。');
  const kind=a.kind||'all';
  ensure(['all','image','video','audio','font','code','data'].includes(kind),'未知的素材类型。');
  return ['media','ls','--limit',limit,'--page',page,'--kind',kind,...(a.q?['--q='+String(a.q).trim()]:[])];
}
async function links(a,call=run) {
  const result=library(await call(mediaArgs({...a,kind:a.kind||'image'})));
  let values=result.items;
  if (a.ids) {
    const ids=[...new Set(String(a.ids).split(/[,，]/).map(s=>s.trim()).filter(Boolean))];
    const lookup=new Map(values.map(x=>[x.id,x]));
    ensure(ids.length&&ids.every(id=>lookup.has(id)),'指定的素材 ID 未全部出现在当前页，未输出部分结果。');
    values=ids.map(id=>lookup.get(id));
  }
  return {...result,items:values,urls:values.map(x=>x.url),page:Number(a.page||1),
    count:values.length,format:a.format||'url',text:values.length?formatLinks(values,a.format):''};
}
module.exports={inspect,finding,links,mediaArgs};
