'use strict';
const {templates,aims}=kit;
const cost={budget:'',reserve:'',floor:'0',opening:'0',recall:false};
let preset='角色与剧情',script=templates[preset].slice(),dirty=false,clicks='',showAudit=false;
let models=[],selectedModels=[],balance=null,words='',playProgress=null;
const choices=()=>({...templates,...cfg.scripts});
const lines=()=>script.filter(x=>x.trim());
const chosenModels=()=>selectedModels.map(id=>models.find(m=>m.id===id)).filter(Boolean);
const pricing=()=>kit.estimate(chosenModels(),lines().length,cost,balance);
const priceText=m=>m.price==null||typeof m.price==='object'?'价格未知':String(m.price)+' 分';
const modelText=m=>[m.name||m.id,m.channel].filter(Boolean).join(' · ');
function test() {
  const top=head('自动测卡',btn('history-chat','messages-square','读取会话')+btn('quick','scan-text','本地快测','soft','','检查文件和预览回复或主开场，无需登录或积分'),
    '按剧本逐轮试玩，自动汇总 AI 八股、伪人感和剧情推进问题。')+
    tabs([['play','clapperboard','剧本测试'],['inspect','list-checks','本地体检'],['audit','monitor-smartphone','双端巡检']],sub,'sub');
  if (sub==='inspect') return draw(top+inspectView());
  if (sub==='audit') return draw(top+auditView());
  const select=`<select id="preset" aria-label="选择剧本">${Object.keys(choices()).map(k=>opt(k,k,preset===k)).join('')}</select>`;
  const rows=script.map((v,i)=>`<div class="turn">
    <span class="number">${String(i+1).padStart(2,'0')}</span>
    <textarea data-turn="${i}" aria-label="第 ${i+1} 轮玩家消息" rows="2" placeholder="写下玩家在这一轮说的话或动作…" maxlength="10000">${esc(v)}</textarea>
    <div class="turn-tools">${btn('move-up','chevron-up','','icon',i,'上移这一轮',i===0)}${btn('move-down','chevron-down','','icon',i,'下移这一轮',i===script.length-1)}${btn('remove','x','','icon danger',i,'删除这一轮')}</div>
    </div>`).join('');
  const left=`<div class="v"><div class="box script-box">
    <div class="script-title">${sectionTitle('scroll-text','测试剧本',select+btn('save','save','','icon','','另存为剧本 · Ctrl+S')+
      (Object.hasOwn(cfg.scripts||{},preset)?btn('remove-script','trash-2','','icon danger','','删除自定义剧本'):''))}</div>
    <div class="script-aim">${ic('crosshair')}<span>${esc(aims[preset]||'每格是一轮玩家输入，按顺序发给所选模型。')}</span></div>
    <div class="turn-list">${rows}</div>
    <div class="bar script-actions">${btn('add','plus','添加一轮','link','','添加一轮',script.length>=20)}<small id="num-turns">${lines().length} / 20</small>${space}
      ${btn('paste-script','clipboard-list','批量填写','flat')}${btn('import-script','file-up','','icon','','导入剧本')+btn('export-script','file-down','','icon','','导出 JSON 剧本')+btn('copy-script','copy','','icon','','复制剧本 JSON')}</div>
    </div>
    <details class="panel script-options"><summary>自定义关注词 <span class="sub">${words?'已设置':'可选'}</span></summary>
      <p class="muted">额外标记角色正文中的用词，按字面查找，用逗号或换行分隔。</p>
      <textarea id="words" rows="2" placeholder="例如  眼底闪过，意味深长">${esc(words)}</textarea>
    </details></div>`;
  const selected=chosenModels();
  const modelBox=selected.length?selected.map(m=>`<div class="model-chip"><div class="text"><b>${esc(m.name)}</b><small>${esc([m.channel,priceText(m)].filter(Boolean).join(' · '))}</small></div>${btn('remove-model','x','','icon',m.id,'取消选择')}</div>`).join(''):
    btn('models','plus','选择测试模型','dashed wide');
  const controls=`<div class="panel v settings-panel">
    ${sectionTitle('sliders-horizontal','测试设置',pill('私有试验副本'))}
    <div class="stack-small">
      <div class="split"><h4>测试模型${selected.length?` · ${selected.length}`:''}</h4>
        ${bar((selected.length?btn('models','list-filter','选择','link mini'):'')+btn('refresh-models','refresh-cw',models.length?'刷新':'读取模型','link mini'),'tight')}</div>
      <div class="model-box">${modelBox}</div>
    </div>${line}
    <div class="stack-small">
      <div class="split"><span class="muted">可用积分 <strong class="balance">${balance??'—'}</strong></span>${btn('fill-budget','calculator','按估价填入','link mini','','按所选模型最高单轮估价设置预留和预算',!selected.length)}</div>
      <div class="fields">
      ${[['budget','总预算','例如 40'],['reserve','单轮预留','例如 10'],['floor','余额下限','保留积分'],['opening','开场序号','0 为主开场']].map(([k,label,hint])=>field(label,`<input type="number" value="${esc(cost[k])}" min="${['floor','opening'].includes(k)?0:1}" step="1" data-cost="${k}" placeholder="${hint}" title="${k==='opening'?'0 为主开场，1 起为备选开场':label+'（整数积分）'}">`)).join('')}
      </div>
    </div>
    <label class="inline muted"><input id="recall" type="checkbox" ${cost.recall?'checked':''}>记录世界书召回详情</label>
    <div id="estimate">${budgetView()}</div>
    <div id="progress">${btn('play','play','开始自动测卡','primary major wide')}</div>
    <p class="cost-note">${ic('shield-check')}上传试验副本，按实际用量扣费。每轮可能超出预留，开始前会再次确认。</p>
  </div>`;
  draw(top+`<div class="grid">${left}${controls}</div>`);
}
function budgetView() {
  const {requests,peak,capacity,amount}=pricing();
  let status=!card?'请先选择角色卡':!lines().length?'请填写玩家消息':!selectedModels.length?'请选择测试模型':'';
  if (!status&&peak&&+cost.reserve>0&&peak>+cost.reserve) status=`单轮预留应至少为 ${peak} 积分`;
  if (!status&&(!+cost.budget||!+cost.reserve)) status='请填写预算和预留';
  if (!status&&capacity<requests) status=`按当前预留可安排 ${capacity} / ${requests} 次请求`;
  if (!status&&balance==null) status='无法核对余额，请刷新模型';
  return `<div class="budget-box"><div class="split"><b>${lines().length} 轮 × ${selectedModels.length} 模型</b><strong>${requests} 次请求</strong></div>
    <small class="${status&&requests?'caution':''}">${esc(status|| (amount===null?'含未知价格，请核对单轮预留':`按当前单价或估价上界合计约 ${amount} 积分`))}</small></div>`;
}
function refreshBudget() {
  if ($('estimate')) $('estimate').innerHTML=budgetView();
  if ($('num-turns')) $('num-turns').textContent=lines().length+' / 20';
}
function inspectView() {
  const r=inspection;
  const tools=btn('check','list-checks','只查文件')+btn('quick','scan-text','本地快测','primary');
  const intro=`<div class="panel v">${sectionTitle('clipboard-check','本地体检',pill('无需登录 · 0 积分'))}
    <p>只查文件会检查正则、素材、显示规则和配置。本地快测还会评测 preview/replies.md 中已有的回复，没有样本时评测主开场。两者都不会发消息。</p>
    ${bar((card?`<div class="text"><b>${esc(current()?.name)}</b><small>${esc(card)}</small></div>`:btn('choose-card','library-big','选择角色卡'))+space+tools)}</div>`;
  if (!r) return intro;
  const details=r.findings.map(x=>`<div class="row">${pill(({info:'提示',warning:'留意',error:'错误'})[x.level],({info:'neutral',warning:'amber',error:'red'})[x.level])}
    <div class="text"><b>${esc(x.where)}</b><p>${esc(x.title)}</p>${x.raw!==x.title?`<details><summary>查看 CLI 原文</summary><small>${esc(x.raw)}</small></details>`:''}</div></div>`).join('');
  return `<div class="v">${intro}<div class="box"><div class="row">${bar(pill(r.counts.error+' 错误','red')+pill(r.counts.warning+' 留意','amber')+pill(r.counts.info+' 提示','blue'))}${space}${btn('inspect-copy','copy','复制给 AI')+btn('inspect-raw','braces','原始结果')}</div>
    ${r.changed.length?`<div class="row"><div class="text muted">有变动的部分　${esc(r.changed.join(' · '))}</div></div>`:''}
    ${details||empty('circle-check','本地检查未发现问题','线上审核和真实试玩仍需单独验证。')}</div></div>`;
}
function auditView() {
  return `<div class="grid"><div class="panel v">
    ${sectionTitle('monitor-smartphone','双端巡检',pill('无需积分'))}
    <div class="fields"><div class="device">${ic('smartphone')}<div><b>手机</b><small>390 × 844</small></div></div>
    <div class="device">${ic('monitor')}<div><b>电脑</b><small>1280 × 860</small></div></div></div>
    ${field('依次点击的按钮（可选）',`<input id="clicks" placeholder="菜单，背包，返回" value="${esc(clicks)}">`)}
    <small>输入按钮原文，逗号分隔。每次点击后会保存截图和输入框内容。</small>
    ${bar(`<label class="inline"><input id="visible" type="checkbox" ${showAudit?'checked':''}>显示预览窗口</label>`+space+btn('audit','scan-line','开始巡检','primary'))}
    </div><div class="panel v">${sectionTitle('scan-eye','巡检内容')}
    <p>对照手机和电脑的截图，检查横向溢出、破图、脚本报错与按钮响应。</p>
    ${note('使用官方预览壳模拟宿主，可能会下载缓存或访问卡片外链。只预览信任的卡。','info','amber')}</div></div>`;
}

async function loadModels() {
  msg('正在读取可用积分和模型…');
  const list=await call('models');
  models=list.models;balance=list.balance;
  selectedModels=selectedModels.filter(id=>models.some(m=>m.id===id));
  test();
  if (!models.length) throw Error('没有识别到模型，请检查授权或 CLI 版本。');
}
async function selectModels() {
  if (!models.length) await loadModels();
  const checked=new Set(selectedModels);
  const groups=[...new Set(models.map(x=>x.group).filter(Boolean))];
  const ok=await modal('选择测试模型',`<div class="bar">
    <div class="searchbox text">${ic('search')}<input id="model-find" type="search" placeholder="搜索名称、渠道或模型 ID" aria-label="搜索模型"></div>
    <select id="model-group" aria-label="模型分组">${opt('','全部分组')+groups.map(g=>opt(g,g)).join('')}</select>
    <label class="muted"><input id="only-selected" type="checkbox">只看已选</label>
    </div><div id="model-results" class="picker"></div><small id="model-note"></small>`,'使用所选模型','取消',{size:'large',focus:'model-find',setup:()=>{
      function count() {
        $('modalInfo').textContent=`已选 ${checked.size} / 8 个模型 · 可用 ${balance??'未知'} 积分`;
        $('ok').textContent=`使用所选模型 (${checked.size})`;
        $('model-results').querySelectorAll('[data-choose]').forEach(box=>{box.disabled=checked.size>=8&&!box.checked});
      }
      function filter() {
        const q=$('model-find').value.trim().toLowerCase(),group=$('model-group').value;
        const items=models.filter(m=>(!group||m.group===group)&&(!$('only-selected').checked||checked.has(m.id))&&
          [m.id,m.name,m.channel,m.family,m.group].join(' ').toLowerCase().includes(q));
        $('model-results').innerHTML=items.map(m=>`<label class="model-option">
          <input type="checkbox" data-choose="${esc(m.id)}" ${checked.has(m.id)?'checked':''}>
          <span class="text"><b>${esc(m.name||m.id)}</b><small>${esc([m.group,m.channel,m.id].filter(Boolean).join(' · '))}</small></span>
          ${pill(priceText(m),m.dynamic?'amber':'neutral')}</label>`).join('')||empty('search','没有符合条件的模型','换个关键词或分组再试。');
        $('model-note').textContent=`显示 ${items.length} / ${models.length} 个 · 动态价格为估算，单轮按实际用量结算`;
        $('model-results').scrollTop=0;count();
      }
      $('model-results').onchange=e=>{
        const box=e.target;if (!box.dataset.choose) return;
        if (box.checked) checked.add(box.dataset.choose);else checked.delete(box.dataset.choose);
        if ($('only-selected').checked) filter();else count();
      };
      $('model-find').oninput=filter;$('model-group').onchange=$('only-selected').onchange=filter;
      filter();
    }});
  if (ok) {selectedModels=[...checked];test()}
}
function progressUI(data) {
  if (!playProgress||!$('progress')) return;
  const {text,done,total,cost:spent}=data;
  playProgress={...playProgress,...data};
  msg(text);
  $('progress').innerHTML=`<div class="stack-small"><b>${esc(text)}</b><progress value="${done}" max="${total}"></progress>
    <small>已收到 ${done} / ${total} 次回复，已确认 ${spent} 积分</small>
    ${btn('stop','square',playProgress.stop?'等待本轮结算…':'停止后续请求','wide danger','','',playProgress.stop)}</div>`;
}
qm.progress(data=>typeof data==='string'?msg(data):progressUI(data));
async function startPlay() {
  if (!card) {await chooseCard();if(!card)return}
  if (!lines().length) throw Error('请至少填写一轮玩家输入。');
  if (!selectedModels.length) {await selectModels();if(!selectedModels.length)return}
  if (!+cost.budget||!+cost.reserve) {
    document.querySelector('[data-cost="budget"]')?.focus();notify('请填写总预算和单轮预留，或点「按估价填入」');return;
  }
  const args={card,script:lines(),models:selectedModels.slice(),...cost,words};
  const preview=await call('plan',args),{peak,capacity}=pricing();
  if (peak>+cost.reserve) throw Error(`所选模型的单轮价格或估价上界为 ${peak} 积分，请提高单轮预留。`);
  if (balance==null||capacity<1) throw Error('余额不足或无法读取，请刷新模型和余额。');
  const ok=await modal('确认上传副本并付费测卡',`<div class="v">
    <div><h3>${esc(current().name)}</h3><small>${esc(card)}</small></div>
    <div class="box">${chosenModels().map(m=>`<div class="row"><span class="text">${esc(modelText(m))}</span>${pill(priceText(m),'neutral')}</div>`).join('')}</div>
    <p>每个模型 ${preview.turns} 轮，共 ${preview.requests} 次请求。开场序号 ${preview.opening}。<br>
    总预算 <b>${preview.budget}</b>，单轮预留 <b>${preview.reserve}</b>，余额下限 <b>${preview.floor}</b> 积分。</p>
    ${capacity<preview.requests?note(`按预留可覆盖 ${capacity} 次，可能在剧本中途停止。`,'triangle-alert','amber'):''}
    ${note('将上传一张独立私有试验卡及引用的素材，占用一个试验名额。每次发送会消耗积分，实际扣费可能超过预留或总预算。停止时等待当前请求结算。','shield-alert','amber')}
    </div>`,'确认付费测卡');
  if (!ok) return;
  playProgress={stop:false};
  progressUI({text:'准备测卡',done:0,total:preview.requests,cost:0});
  $('progress').scrollIntoView({block:'nearest'});
  try {
    const r=await call('play',{...args,spend:true,yes:true,trial:true});
    balance=null;return showReport(r);
  } finally {playProgress=null;if(tab==='test')test()}
}
function setScript(next,title='空白剧本',modified=true) {
  script=next.slice();preset=title;dirty=modified;test();
}
function hasScriptChanges() {
  const original=(choices()[preset]||[]).filter(x=>x.trim());
  return dirty&&lines().length>0&&JSON.stringify(original)!==JSON.stringify(lines());
}
async function replaceScript(next,title,modified) {
  if (hasScriptChanges()&&!await confirmOp('替换当前剧本','当前有未另存的改动。替换后仍可在剧本列表找到已另存的版本。','替换')) {
    if ($('preset')) $('preset').value=preset;return;
  }
  setScript(next,title,modified);
}
async function benchAction(id,v) {
  switch (id) {
    case 'sub':sub=v;return test();
    case 'preset':return replaceScript(choices()[v],v,false);
    case 'add':
      if (script.length>=20) throw Error('每组最多 20 轮。');
      script.push('');dirty=true;test();document.querySelector(`[data-turn="${script.length-1}"]`).focus();return;
    case 'move-up':case 'move-down':{
      const i=+v,j=i+(id==='move-up'?-1:1);
      if (j<0||j>=script.length) return;
      [script[i],script[j]]=[script[j],script[i]];dirty=true;test();document.querySelector(`[data-turn="${j}"]`).focus();return;
    }
    case 'remove':script.splice(+v,1);if(!script.length)script.push('');dirty=true;return test();
    case 'save':{
      const parsed=kit.parseScript(JSON.stringify(lines()));
      const name=await ask('另存剧本','剧本名称',Object.hasOwn(cfg.scripts||{},preset)?preset:'');if(!name)return;
      if(Object.hasOwn(templates,name))throw Error('请换一个名称，避免和内置剧本重名。');
      if(Object.hasOwn(cfg.scripts||{},name)&&!await confirmOp('覆盖已存剧本',name,'覆盖'))return;
      cfg.scripts=await call('script',{name,script:parsed});setScript(parsed,name,false);notify('剧本已保存');return;
    }
    case 'remove-script':
      if(await confirmOp('删除自定义剧本',`删除「${preset}」的已存版本，当前编辑框保留。`,'删除',true)) {
        cfg.scripts=await call('remove-script',{name:preset,yes:true});setScript(script);
      }return;
    case 'paste-script':
      if(await modal('批量填写剧本',`<div class="stack-small"><small>每行一轮，或粘贴 JSON 字符串数组。最多 20 轮。</small><textarea rows="9" id="bulk" placeholder="我推开门。&#10;我没有回答，走到窗边。"></textarea><label class="inline"><input type="checkbox" id="append-script">追加到现有剧本末尾</label></div>`,'填入剧本','取消',{focus:'bulk'})) {
        const next=kit.parseScript($('bulk').value);
        if ($('append-script').checked) return setScript(kit.parseScript(JSON.stringify([...lines(),...next])));
        return replaceScript(next);
      }return;
    case 'import-script':{const next=await call('pick-script');if(next)return replaceScript(next);return}
    case 'copy-script':return copyText(JSON.stringify(kit.parseScript(JSON.stringify(lines())),null,2),'已复制 JSON 剧本');
    case 'export-script':if(await call('export-script',{script:lines()}))notify('剧本已导出');return;
    case 'models':return selectModels();
    case 'refresh-models':await loadModels();return selectedModels.length?notify('已刷新模型和余额'):selectModels();
    case 'remove-model':selectedModels=selectedModels.filter(x=>x!==v);return test();
    case 'fill-budget':{
      const {peak,requests}=pricing();
      if(!peak||!requests) throw Error('有未知价格，或剧本为空。请检查内容后手动填写。');
      cost.reserve=String(peak);cost.budget=String(peak*requests);test();notify('已按最高单轮估价填入，可继续修改');return;
    }
    case 'play':return startPlay();
    case 'quick':{
      if(!card)await chooseCard();
      if(!card)return;
      msg('正在检查文件和已有文案…');
      return showReport(await call('quick',{card,words}));
    }
    case 'check':requireCard();inspection=await call('inspect',arg());sub='inspect';return test();
    case 'inspect-raw':return textBox('Hearthroom 原始结果',inspection.raw);
    case 'inspect-copy':return copyText('请根据本地体检结果，先列出阻断问题和最小修复方案，区分发布提示。不要上传、推送或发起付费操作。\n'+JSON.stringify(inspection.findings,null,2));
    case 'audit':{
      requireCard();const labels=clicks.split(/[,，]/).map(x=>x.trim()).filter(Boolean);
      if(labels.length>16)throw Error('一次最多依次点击 16 个按钮。');
      msg('正在启动预览并检查手机和电脑画面…');
      return showReport(await call('audit',{card,clicks:labels,show:showAudit}));
    }
    case 'history-chat':
      if(!requireCard().id)throw Error('请先选择已关联线上卡号的角色卡。');
      if(await confirmOp('读取近期会话',`${current().name} · ${current().id}\n最多读取 60 条消息并评测归档。没有会话时平台可能初始化会话，不发送消息。`,'读取并评测'))
        return showReport(await call(id,{card,words}));
      return;
  }
}
