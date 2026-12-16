'use strict';
const demo=`玩家：我把写着九点的纸条递给他，问他见过谁。
角色：他停了一秒，把纸条塞进口袋。“八点五十分，楼下有辆白车。”
玩家：我没答应跟他走。我去窗边看那辆车。
角色：他喉结滚了滚。你不由自主地点了点头。他拉开窗帘，街上只剩一串湿漉漉的车辙。
玩家：那张纸条呢？
角色：他停了一秒。“我从没见过什么纸条。”这不是拒绝，而是试探。`;
const categories=[
  ['八股','AI 八股','style','feather','amber','重复动作、模板比喻、解释情绪的旁白'],
  ['伪人感','伪人感','uncanny','user-round-search','plum','替玩家决定、反应机械、客服式递话'],
  ['推进','剧情推进','stall','route','blue','跨轮复读、连续用问句把剧情推回去'],
  ['协议','格式与协议','protocol','braces','green','标签未闭合、回复被截断、指令外露']
];
let log='',logTitle='',single=false,reportTab='md',parentReport=null,reportRows=[],reportSearch='',reportKind='';
let typeFilter='',markFilter='',query='',limit=32,roundLimit=40;
const runId=()=>record.id||pathName(record.dir);
const reportArg=()=>({card,id:runId(),modelIndex:record.modelIndex});
const category=type=>categories.find(x=>x[0]===type)||[type,type,'','circle','neutral'];
function review() {
  const tools=btn('sample','book-open','填入示例')+btn('import','file-up','导入记录');
  const top=head('剧情评测',tools,'从对话原文定位套话和不自然的反应。全程本地分析，无需登录或积分。');
  const intro=`<div class="panel v intro-cats">${sectionTitle('scan-search','会检查什么')}
    ${categories.map(([,name,,icon,color,desc])=>`<div class="category-info ${color}"><span class="cat-icon">${ic(icon)}</span><div class="text"><h4>${name}</h4><small>${desc}</small></div></div>`).join('')}
    ${line}<small>只分析角色正文里的语气与动作。玩家输入提供上下文，隐藏状态和代码不计入文风统计。</small></div>
    <div class="panel v">${sectionTitle('highlighter','作者关注词',pill('可选','neutral'))}
      <textarea id="words" rows="2" aria-label="作者关注词" placeholder="用逗号分隔，如  眸色，低笑">${esc(words)}</textarea>
      <small>额外标记你的用词偏好，自动测卡也会沿用本次设置。</small></div>`;
  const mode=`<div class="segmented">${btn('mode','','多轮对话',!single?'on':'','many')+btn('mode','','单段正文',single?'on':'','one')}</div>`;
  draw(top+`<div class="grid"><div class="panel v editor">${sectionTitle('messages-square',single?'角色正文':'对话记录',mode)}
    <input id="log-title" aria-label="报告名称" maxlength="90" placeholder="报告名称（可选，例如 第三章 · 雨巷重逢）" value="${esc(logTitle)}">
    <div class="stack-small"><textarea id="log" rows="11" aria-label="评测原文" spellcheck="false" placeholder="${single?'粘贴一段角色描写或回复，无需添加发言人。':'玩家：我推开门，停在门口。&#10;角色：门后落下一封信。&#10;&#10;可粘贴文本，或拖入 TXT、JSON、JSONL、Markdown 聊天记录。'}">${esc(log)}</textarea>
      ${bar(`<span class="muted" id="log-size">${log.trim().length.toLocaleString()} 字符</span>`+space+btn('clear-log','eraser','清空','link mini'))}</div>
    <div class="editor-footer">${bar(`<span class="text muted">${ic('folder-closed')} ${esc(card?current()?.name+' / 测试报告':'助手本地报告')}</span><kbd>Ctrl + Enter</kbd>`+btn('review','scan-text','生成评测报告','primary major'))}</div>
    </div><div class="v">${intro}</div></div>`);
}
function reportListRows() {
  const filtered=reportRows.filter(r=>(!reportKind||r.source===reportKind)&&
    [r.title,r.source,r.model,...(r.models||[])].join(' ').toLowerCase().includes(reportSearch.toLowerCase()));
  $('report-count').textContent=filtered.length+' 份';
  $('report-list').innerHTML=filtered.map(r=>{
    const m=r.metrics;
    return `<div class="row report-row">
      ${m?.turns?`<input type="checkbox" aria-label="选择报告用于对比" data-compare="${esc(r.id)}" ${comparison.includes(r.id)?'checked':''} ${comparison.length>=2&&!comparison.includes(r.id)?'disabled':''}>`:ic('monitor-smartphone')}
      <button class="report-name text" data-act="report" data-v="${esc(r.id)}"><b>${esc(r.title||'未命名报告')}</b>
        <small>${esc([date(r.id,true),r.source,r.model||(r.models?.length?r.models.length+' 个模型':'')].filter(Boolean).join(' · '))}</small></button>
      <div class="bar tight">${m?.turns?pill(m.turns+' 轮','neutral'):''}${m?.style!=null?pill('八股 '+m.style,'amber')+pill('伪人感 '+m.uncanny,'plum'):''}${r.stop?pill(r.uncertain?'待核账':'已停止','red'):''}</div>
      ${btn('report','chevron-right','','icon',r.id,'打开评测报告')}</div>`;
  }).join('')||empty('files',reportRows.length?'没有匹配的报告':'这里还没有报告',reportRows.length?'试试其他名称或来源。':'自动测卡和剧情评测完成后会保存在这里。',btn('nav','notebook-pen','去评测','soft','log'));
  const b=document.querySelector('[data-act=compare]');
  b.disabled=comparison.length!==2;
  b.innerHTML=ic('columns-2')+`对比报告（${comparison.length}/2）`;
}
async function reportList() {
  reportRows=await call('reports',arg());
  comparison=comparison.filter(id=>reportRows.some(r=>r.id===id));
  const sources=[...new Set(reportRows.map(r=>r.source).filter(Boolean))];
  if(!sources.includes(reportKind))reportKind='';
  draw(head('测试报告',btn('compare','columns-2','对比报告')+btn('nav','plus','新建评测','primary','log'),
    card?'当前只显示「'+current().name+'」的报告。切换顶部角色卡可查看其他记录。':'当前显示独立评测报告。选择角色卡可查看该卡的历史记录。')+
    `<div class="v"><div class="bar"><div class="searchbox text">${ic('search')}<input id="report-search" type="search" aria-label="搜索报告" placeholder="按标题或模型查找" value="${esc(reportSearch)}"></div>
      <select id="report-kind" aria-label="报告来源">${opt('','全部来源')+sources.map(x=>opt(x,x,x===reportKind)).join('')}</select>
      <span id="report-count" class="muted"></span></div>
      <div class="box" id="report-list"></div><small>勾选两份评测报告，按命中轮数占比查看修改前后的变化。</small></div>`);
  reportListRows();
}
function showReport(r,parent=null) {
  record=r;parentReport=parent;tab='reports';reportTab='md';
  typeFilter='';markFilter='';query='';limit=32;roundLimit=40;
  chrome();view(r);$('page').scrollTop=0;
}
function view(r=record) {
  const available=r.plot!=null,multi=Array.isArray(r.summary);
  const tabsList=r.quick&&!r.plot?[['md','file-search','检查结果']]:r.results?[['md','monitor-smartphone','巡检详情']]:[
    ['md',multi?'columns-2':'scan-search',multi?'模型对照':'问题定位'],
    ...(available?[['plot','book-open','逐轮剧情'],['ai','sparkles','AI 复核']]:[]),['raw','file-text','完整总结']];
  const tools=(parentReport?btn('parent','arrow-left','模型对照'):btn('nav','arrow-left','报告列表','','reports'))+
    (card&&available&&r.metrics?.turns&&r.quick?.file!=='welcome.md'?btn('replay','monitor-play','双端回放'):'')+btn('open','folder-open','','icon',r.dir,'打开报告目录');
  const subtitle=[r.meta.source,r.meta.model,date(runId(),true),r.metrics?.turns?`${r.metrics.turns} 轮`:'',r.metrics?.chars!=null?`${r.metrics.chars.toLocaleString()} 字正文`:'',r.meta.billing].filter(Boolean).join('  ·  ');
  const barTop=head(r.meta.title||'评测报告',tools,subtitle)+tabs(tabsList,reportTab,'reportTab');
  let body;
  if(r.results) body=auditReport(r);
  else if(reportTab==='raw') body=`<div class="panel report">${bar(btn('copy-md','copy','复制总结'),'end')}${rich(r.md||'')}</div>`;
  else if(reportTab==='ai') body=aiReport(r);
  else if(multi) body=reportTab==='plot'?`<div class="panel report">${rich(r.plot||'暂无剧情')}</div>`:jointView(r);
  else if(reportTab==='plot') body=plotView(r);
  else if(r.hits) body=evidenceView(r);
  else body=`<div class="panel report">${rich(r.md||'')}</div>`;
  if(reportTab==='md'&&r.quick&&available) {
    const {counts,note:source,protocol}=r.quick;
    body='<div class="v">'+note(source,'file-search')+'<details class="panel quick-info" '+(counts.error||counts.warning||r.quick.replay?.overThreshold?'open':'')+'><summary>文件检查　'+counts.error+' 错误 · '+counts.warning+' 留意 · '+counts.info+' 提示</summary>'+
      (protocol?'<p>'+esc(protocol)+'</p>':'')+r.quick.findings.map(x=>'<div class="row">'+pill(x.where,x.level==='error'?'red':x.level==='warning'?'amber':'neutral')+'<div class="text">'+esc(x.title)+(x.raw!==x.title?'<small>'+esc(x.raw)+'</small>':'')+'</div></div>').join('')+'</details>'+body+'</div>';
  }
  draw(barTop+body);
  if ($('hit-list')) updateHits();
}
function auditReport(r) {
  const shellWarnings=r.results.flatMap(x=>x.shellWarnings||[]);
  const shellNote=shellWarnings.length?note('预览壳单独报告了 '+new Set(shellWarnings).size+' 条告警。'+(shellWarnings.some(x=>x.includes('sandbox-zh.js'))?'中文脚本没有按 JavaScript 类型提供，部分界面文案可能显示为其他语言。':'')+'详情见下方原始记录。','info','amber'):'';
  return `<div class="v">${shellNote}<div class="shots">${r.results.map((x,i)=>`<div class="panel v">
    ${sectionTitle(i?'monitor':'smartphone',x.width+' × '+x.height)}
    ${x.img?`<button class="shot" data-act="zoom-shot" data-v="${i}"><img alt="${x.width} 像素巡检截图" src="${esc(x.img)}"></button>`:'<small>截图文件缺失</small>'}
    ${bar([['脚本错误',x.errors?.length],['破图',x.frames.flatMap(f=>f.broken).length],['网络失败',x.failed?.length],['未命中',x.actions.filter(a=>!a.hit).length]].map(([s,v])=>pill(s+' '+(v||0),v?'red':'neutral')).join(''))}
    </div>`).join('')}</div><div class="panel report">${rich(r.md)}</div></div>`;
}
function jointView(r) {
  const plan=r.plan||{}, rows=r.summary||[];
  const summary=rows.map((m,i)=>`<div class="model-row">
    <div class="text"><b>${esc(m.model)}</b><small>${m.turns} / ${m.expected||m.turns} 轮${m.complete===false?' · 未跑完':''}${m.cost!=null?' · 已确认 '+m.cost+' 积分':''}</small></div>
    ${categories.map(([,label,key])=>`<span aria-label="${label}">${m[key]??'—'}</span>`).join('')}
    ${btn('model-detail','chevron-right','查看原句','mini',i+1)}</div>`).join('');
  return `<div class="v">
    ${note(`${r.stop||'剧本完成'} · 收到 ${r.metrics.turns}${plan.requests?' / '+plan.requests:''} 轮回复，已确认扣费 ${r.cost} 积分。${r.uncertain?'有未核对的账单，请先查账，不要重复发送。':''}`,r.stop?'triangle-alert':'circle-check',r.stop?'amber':'')}
    <div class="box"><div class="model-row labels"><b>模型 / 轮次</b><span>AI 八股</span><span>伪人感</span><span>推进</span><span>协议</span><span>详情</span></div>
      ${summary||empty('inbox','没有收到可分析的回复','请查看停止原因和进度记录。')}</div>
    <small>数值为命中线索的轮数。一轮可命中多类，未完成的剧本不参与质量排名。</small>
    ${rows.length>1?`<div class="panel v">${sectionTitle('git-compare-arrows','跨模型共现')}
    ${r.shared?.map(g=>`<div><b>${esc(g.name)}</b>　${pill(g.models.length+' 个模型','neutral')} ${g.rounds.length?pill('同轮出现 · 第 '+g.rounds.join('、')+' 轮','amber'):''}<small>${esc(g.models.map(x=>x.model+' · 第 '+x.rounds.join('、')+' 轮').join('　/　'))}</small></div>`).join('')||'<p class="muted">未发现相同问题，或样本不足。</p>'}</div>`:''}
    ${r.log?.length?`<details class="panel"><summary>逐轮账单与进度</summary>${r.log.map(row=>`<div class="row"><div class="text">${esc(row.model)} · 第 ${row.n} 轮<small>余额 ${row.before} → ${row.after??'待核对'}${row.additional?'，额外变化 '+row.additional:''}</small></div>${esc(row.status)}　${row.charge??'—'} 积分</div>`).join('')}</details>`:''}
    ${plan.script?bar(btn('reuse','rotate-ccw','复用本次剧本')+btn('copy-md','copy','复制综合报告')):''}
    </div>`;
}

function metricCards(r) {
  return categories.map(([type,label,key,icon,color])=>{
    const count=r.metrics[key]||0;
    return `<button class="metric ${color} ${typeFilter===type?'selected':''}" data-act="metric" data-v="${type}" aria-pressed="${typeFilter===type}">
      <span class="metric-name">${ic(icon)}${label}</span>
      <span><strong>${count}</strong> / ${r.metrics.turns} 轮</span>
      <progress max="${r.metrics.turns||1}" value="${count}"></progress></button>`;
  }).join('');
}
function evidenceView(r) {
  return `<div class="v"><div class="metrics">${metricCards(r)}</div>
    <small>点击类别筛选。数字按轮去重，同一轮可命中多类。规则只提供线索，不能据此判定是否由 AI 创作。</small>
    <div class="bar hit-tools">${btn('metric','list-filter',typeFilter?'全部类型':'全部线索',typeFilter?'':'soft','')}
      <select id="mark-filter" aria-label="按标记筛选">${[['','未忽略'],['priority','优先复核'],['keep','待改稿'],['skip','已忽略'],['all','含已忽略']].map(([v,t])=>opt(v,t,v===markFilter)).join('')}</select>
      <div class="searchbox text">${ic('search')}<input id="hit-search" type="search" aria-label="搜索线索" placeholder="搜索问题、原句或轮次" value="${esc(query)}"></div>
      ${btn('copy-fixes','copy','复制改稿清单','primary','','优先复制已标记为待改稿的线索，未标记时复制当前筛选结果')}
    </div><div id="hit-info" class="muted"></div><div id="hit-list" class="v"></div></div>`;
}
function marked(h) {return record.marks?.[h.id]||''}
function hitsForView() {
  const q=query.trim().toLowerCase();
  return (record.hits||[]).filter(h=>{
    if (typeFilter&&h.type!==typeFilter) return false;
    if (markFilter==='keep'||markFilter==='skip') {if(marked(h)!==markFilter)return false}
    else if (markFilter!=='all'&&marked(h)==='skip')return false;
    if (markFilter==='priority'&&h.priority<2)return false;
    return !q||[h.label,h.quote,h.type,`第${h.n}轮`].join(' ').toLowerCase().includes(q);
  }).sort((a,b)=>b.priority-a.priority||a.n-b.n);
}
function highlight(text,match) {
  const start=match?text.indexOf(match):-1;
  if (start<0) return esc(text);
  return esc(text.slice(0,start))+`<mark>${esc(match)}</mark>`+esc(text.slice(start+match.length));
}
function updateHits() {
  const filtered=hitsForView(),kept=record.hits.filter(h=>marked(h)==='keep').length,skipped=record.hits.filter(h=>marked(h)==='skip').length;
  document.querySelector('[data-act=copy-fixes]').disabled=!kept&&!filtered.some(h=>marked(h)!=='skip');
  $('hit-info').textContent=`显示 ${Math.min(limit,filtered.length)} / ${filtered.length} 处 · 优先复核排在前面　｜　全篇待改稿 ${kept} 处，已忽略 ${skipped} 处`;
  const rows=filtered.slice(0,limit).map(h=>{
    const [,,key,,color]=category(h.type),flag=marked(h);
    const related=(h.related||[]).slice(0,4).map(n=>btn('jump','corner-up-left','第 '+n+' 轮','link mini',n)).join('');
    return `<article class="panel issue ${color} ${flag==='skip'?'ignored':''}">
      <div class="bar tight">${pill(key==='style'?'AI 八股':h.type,color)}<h4>${esc(h.label)}</h4>${h.priority>1?pill('优先复核','red'):''}
        ${space}${related}${btn('jump','book-open','第 '+h.n+' 轮 · 上下文','link mini',h.n)}</div>
      <blockquote>${highlight(h.quote,h.match)}</blockquote>
      <p class="reason">${esc(h.reason||'请结合上下文核实。')}</p>
      <p class="fix"><b>改写建议</b>${esc(h.fix||'核对人物动机与场景。')}</p>
      <div class="bar tight issue-actions">${flag==='keep'?pill('待改稿'):(flag==='skip'?pill('已忽略','neutral'):'')}${space}
        ${btn('mark-skip',flag==='skip'?'undo-2':'eye-off',flag==='skip'?'撤销忽略':'忽略','flat mini',h.id)}
        ${btn('mark-keep',flag==='keep'?'check':'bookmark',flag==='keep'?'移出清单':'加入改稿',flag==='keep'?'mini soft':'mini',h.id)}</div>
      </article>`;
  }).join('');
  $('hit-list').innerHTML=rows+(filtered.length>limit?btn('more-hits','chevron-down','继续显示线索','wide'):'')||
    `<div class="box">${empty('circle-check',record.hits.length?'当前条件下没有线索':'没有命中本地规则',record.hits.length?'换个类别，或清除筛选条件。':'角色动机、身份和时空逻辑仍需结合原文复核。',record.hits.length?btn('reset-filter','rotate-ccw','重置筛选'):btn('reportTab','book-open','查看逐轮剧情','','plot'))}</div>`;
}
function bodyWithHighlights(row,hits) {
  const text=row.body||row.summary||'（正文为空）';
  const ranges=hits.filter(h=>h.match&&h.start>=0&&text.slice(h.start,h.start+h.match.length)===h.match)
    .sort((a,b)=>a.start-b.start||b.match.length-a.match.length);
  let out='',end=0;
  for (const hit of ranges) {
    if (hit.start<end) continue;
    out+=esc(text.slice(end,hit.start))+`<mark title="${esc(hit.label)}">${esc(hit.match)}</mark>`;end=hit.start+hit.match.length;
  }
  return out+esc(text.slice(end));
}
function plotView(r) {
  if (!r.rows) return `<div class="panel report">${rich(r.plot||'')}</div>`;
  const byRound=Object.groupBy(r.hits||[],h=>h.n);
  return `<div class="v"><div class="bar">${btn('copy-plot','copy','复制剧情摘要')+btn('reuse','rotate-ccw','复用玩家输入')+space}
    <label class="muted">跳转至 <select id="go-round">${r.rows.map(row=>opt(row.n,'第 '+row.n+' 轮')).join('')}</select></label></div>
    <details class="panel"><summary>查看剧情摘要与连贯性线索</summary><div class="report">${rich((r.plot||'').split(/\n## 第 \d+ 轮/)[0])}</div></details>
    ${r.rows.slice(0,roundLimit).map(row=>{
      const hits=byRound[row.n]||[];
      const issues=[...new Map(hits.map(h=>[h.label,h])).values()];
      return `<article id="round-${row.n}" class="panel v round" tabindex="-1">
        <div class="bar"><h3>第 ${row.n} 轮</h3>${pill(row.length+' 字','neutral')}${row.cost!=null?pill(row.cost+' 积分','neutral'):''}${space}${btn('copy-turn','copy','复制本轮','mini',row.n)}</div>
        ${row.user?`<div class="role-line"><b>玩家</b><div class="prose">${esc(row.user)}</div></div>`:''}
        <div class="role-line"><b>角色</b><div class="prose">${bodyWithHighlights(row,hits)}</div></div>
        ${issues.length?bar(issues.map(h=>pill(h.label,category(h.type)[4])).join('')+space+btn('round-hits','scan-search','看本轮线索','link mini',row.n),'tight'):''}
      </article>`;
    }).join('')}${r.rows.length>roundLimit?btn('more-rounds','chevron-down','显示更多轮次','wide'):''}</div>`;
}
function aiReport(r) {
  return `<div class="v"><div class="panel v">${sectionTitle('clipboard-list','交给你选择的 AI')}
    <p>改稿清单只含问题摘录和修改方向。完整复核包包含玩家输入、角色正文和评测要求，适合检查跨轮因果与角色动机。</p>
    ${bar((r.hits?.length?btn('copy-fixes','list-checks','复制改稿清单','primary'):'')+btn('packet','copy','复制完整复核包'))}
    ${note('只复制到系统剪贴板。将材料发给其他人或外部模型前，请检查隐私。','lock-keyhole')}
    </div><div class="panel v">${sectionTitle('cpu','本机模型深评',btn('ai','sparkles','调用 Ollama'))}
    <small>使用本机 127.0.0.1:11434 的模型，结果另存为「剧情深评.md」。请只选已部署的离线模型。</small>
    ${r.ai?`<div class="report">${rich(r.ai)}</div>`:'<p class="muted">这份报告还没有模型深评。</p>'}</div></div>`;
}
function revisionPacket() {
  const {task,count,...data}=kit.revisionData(record,hitsForView());
  if (!count) throw Error('没有可复制的线索。请调整筛选，或先加入改稿清单。');
  return {text:task+'\n'+JSON.stringify(data,null,2),count};
}

async function compareReports() {
  const items=await Promise.all(comparison.map(id=>call('report',{id,card})));
  const [a,b]=items;
  if (!a?.metrics?.turns||!b?.metrics?.turns||a.metrics.style==null||b.metrics.style==null)
    throw Error('请选择两份有完整分类指标的报告。');
  const scriptFor=r=>r.plan?.script||r.rows?.map(x=>x.user);
  const same=scriptFor(a)?.some(s=>s)&&JSON.stringify(scriptFor(a))===JSON.stringify(scriptFor(b));
  const method=items.map(r=>r.meta.model||r.summary?.map(x=>x.model).join('、')||'未知');
  const ratio=(r,key)=>100*r.metrics[key]/r.metrics.turns;
  const describe=(r,key)=>`${r.metrics[key]}/${r.metrics.turns} 轮 · ${+ratio(r,key).toFixed(1)}%`;
  const rows=categories.map(([,label,key])=>{
    const delta=+(ratio(b,key)-ratio(a,key)).toFixed(1);
    return `<tr><th>${label}</th><td>${describe(a,key)}</td><td>${describe(b,key)}</td><td>${pill((delta>0?'+':'')+delta+' 个百分点',delta>0?'amber':delta===0?'neutral':'')}</td></tr>`;
  }).join('');
  const labels=r=>new Set((r.groups||r.shared||[]).map(g=>g.name));
  const diff=(l,r)=>[...labels(l)].filter(key=>!labels(r).has(key)).join('、')||'无';
  const comparable=same&&method[0]!=='未知'&&method[0]===method[1]&&!a.stop&&!b.stop&&a.meta.version===b.meta.version;
  await modal('两次评测对比',`<div class="v">${items.map((r,i)=>`<div class="bar">${pill(i?'B':'A')}<div class="text">${esc(r.meta.title)}<small>${esc([date(r.id,true),method[i]].join(' · '))}</small></div></div>`).join('')}
    <table><thead><tr><th>线索</th><th>先选 A</th><th>后选 B</th><th>B − A</th></tr></thead><tbody>${rows}</tbody></table>
    ${a.groups&&b.groups?`<p>只在 A 出现　${esc(diff(a,b))}<br>只在 B 出现　${esc(diff(b,a))}</p>`:''}
    ${note(comparable?'玩家输入和模型一致。可结合原句核对变化。':'剧本、模型、规则版本或完成情况不完全一致或未知。占比仅供参考，不能直接判定改稿效果。','info',comparable?'':'amber')}
    </div>`,'关闭','',{size:'large'});
}
function jumpRound(n) {
  reportTab='plot';roundLimit=Math.max(roundLimit,Number(n));
  view();$('go-round').value=String(n);
  const element=$('round-'+n);element?.focus({preventScroll:true});element?.scrollIntoView({block:'center'});
}
async function reportAction(id,v) {
  switch(id) {
    case 'mode':single=v==='one';return review();
    case 'clear-log':if(log&&!await confirmOp('清空评测输入','仅清空当前编辑框，已生成的报告会保留。','清空'))return;log='';logTitle='';return review();
    case 'sample':
      if(log.trim()&&log!==demo&&!await confirmOp('填入示例','会替换当前编辑框内容，已保存的报告不受影响。','替换'))return;
      log=demo;logTitle='雨巷来信 · 示例评测';single=false;return review();
    case 'drop-log':case 'import':{
      let s;
      if(id==='drop-log'){
        if(v.length!==1||!/[.](json|jsonl|txt|md)$/i.test(v[0].name))throw Error('请一次拖入一份 TXT、JSON、JSONL 或 Markdown 聊天记录。');
        s=kit.decodeText(await v[0].arrayBuffer());
      }else s=await call('pick-log');
      if(s==null)return;
      if(log.trim()&&!await confirmOp('导入对话','替换当前编辑框内容？','导入'))return;
      log=s;logTitle=id==='drop-log'?v[0].name.replace(/\.[^.]+$/,'').slice(0,90):'';
      single=false;review();notify('记录已导入，确认后生成评测报告');return;
    }
    case 'review':
      if(!log.trim())throw Error('请先填写对话，或使用「填入示例」。');
      msg('正在本地评测和整理证据…');
      return showReport(await call('review',{card,text:log,title:logTitle,words,single}));
    case 'report':return showReport(await call('report',{card,id:v}));
    case 'compare':return compareReports();
    case 'reportTab':reportTab=v;view();$('page').scrollTop=0;return;
    case 'model-detail':{
      const parent=parentReport||record;
      return showReport(await call('report',{card,id:runId(),modelIndex:+v}),parent);
    }
    case 'parent':return showReport(parentReport);
    case 'metric':typeFilter=v===typeFilter?'':v;limit=32;view();return;
    case 'reset-filter':typeFilter='';markFilter='';query='';limit=32;return view();
    case 'mark-keep':case 'mark-skip':{
      const next=id==='mark-keep'?'keep':'skip',value=record.marks?.[v]===next?'':next;
      record.marks=await call('mark',{...reportArg(),hit:v,value});updateHits();return;
    }
    case 'more-hits':limit+=32;return updateHits();
    case 'more-rounds':roundLimit+=40;return view();
    case 'jump':return jumpRound(v);
    case 'round-hits':reportTab='md';query=`第${v}轮`;typeFilter='';markFilter='all';limit=32;view();$('page').scrollTop=0;return;
    case 'copy-turn':{
      const row=record.rows[+v-1];return copyText(`玩家：${row.user}\n角色：${row.body}`,'已复制第 '+v+' 轮');
    }
    case 'copy-plot':return copyText(record.plot,'已复制剧情摘要');
    case 'copy-md':return copyText(record.md,'已复制完整总结');
    case 'copy-fixes':{
      const packet=revisionPacket();return copyText(packet.text,`已复制 ${packet.count} 条改稿线索`);
    }
    case 'packet':return copyText(await call('packet',reportArg()),'已复制完整复核包，分享前请检查隐私');
    case 'ai':{
      const model=await ask('本机 Ollama 深评','已部署的本地模型名称。会将本报告对话送往本机 Ollama 服务，覆盖此报告的旧深评。');
      if(!model)return;msg('本机模型评测中…');
      record.ai=await call('ai',{...reportArg(),model});return view();
    }
    case 'replay':{
      let modelIndex=record.modelIndex;
      if(record.summary){
        const ok=await modal('选择要回放的模型',field('只在本地预览当前卡片',`<select id="replay-model">${record.summary.map((m,i)=>opt(i+1,m.model)).join('')}</select>`),'开始回放');
        if(!ok)return;modelIndex=+$('replay-model').value;
      }
      msg('正在双端回放，等待官方预览壳…');
      return showReport(await call('audit',{card,replay:runId(),modelIndex}));
    }
    case 'reuse':{
      const list=record.plan?.script||record.rows.map(x=>x.user).filter(Boolean);
      if(!list.length)throw Error('这份记录没有玩家输入。');
      const next=kit.parseScript(JSON.stringify(list.slice(0,20)));
      if(!await confirmOp('复用玩家输入',`把${list.length>20?'前 20':list.length} 轮输入填入自动测卡，替换当前编辑框。不会创建副本或发消息。`,'填入剧本'))return;
      tab='test';sub='play';preset='空白剧本';script=next;dirty=true;return render();
    }
    case 'zoom-shot':return modal('巡检截图',`<img class="heroimg" src="${esc(record.results[v].img)}" alt="巡检截图">`,'关闭','',{size:'wide'});
  }
}
