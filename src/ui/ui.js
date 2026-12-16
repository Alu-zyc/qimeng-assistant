'use strict';
const $=id=>document.getElementById(id);
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const kit=window.QMKit,icons=new Map();
function ic(name) {
  if (!name) return '';
  if (!icons.has(name)) {
    const key=name.split('-').map(part=>part[0].toUpperCase()+part.slice(1)).join('');
    if (!lucide.icons[key]) console.warn('图标缺失',key);
    const svg=lucide.createElement(lucide.icons[key]||lucide.icons.Circle);
    svg.setAttribute('aria-hidden','true');
    icons.set(name,svg.outerHTML);
  }
  return icons.get(name);
}
function btn(id,icon,text='',cls='',v='',tip='',disabled=false) {
  return `<button type="button" class="${cls||(!text?'icon':'')}" title="${esc(tip||text)}" aria-label="${esc(tip||text)}" data-act="${id}" data-v="${esc(v)}" ${disabled?'disabled':''}>${ic(icon)}${esc(text)}</button>`;
}
const opt=(v,t,sel=false)=>`<option value="${esc(v)}" ${sel?'selected':''}>${esc(t)}</option>`;
const space='<div class="spacer"></div>',line='<div class="sep"></div>';
const bar=(s,cls='')=>`<div class="bar ${cls}">${s}</div>`;
const pill=(t,kind='')=>`<span class="pill ${kind===true?'amber':kind||''}">${esc(t)}</span>`;
const note=(text,icon='info',tone='')=>`<div class="notice ${tone}">${ic(icon)}<span>${esc(text)}</span></div>`;
const empty=(icon,title,detail='',actions='')=>`<div class="empty"><div class="empty-icon">${ic(icon)}</div><h3>${esc(title)}</h3>${detail?`<p>${esc(detail)}</p>`:''}${actions?bar(actions):''}</div>`;
const head=(title,tools='',description='')=>`<div class="heading"><div class="text"><h1>${esc(title)}</h1>${description?`<p>${esc(description)}</p>`:''}</div>${tools?bar(tools):''}</div>`;
const tabs=(items,selected,op)=>`<div class="tabbar">${items.map(([v,icon,t])=>btn(op,icon,t,v===selected?'on':'',v)).join('')}</div>`;
const sectionTitle=(icon,t,actions='')=>bar(`<h3>${ic(icon)}${esc(t)}</h3>${space}${actions}`,'section-title');
const field=(label,control)=>`<label class="field">${esc(label)}${control}</label>`;
const pathName=p=>String(p).split(/[\\/]/).pop();
const viewPath=s=>String(s||'').split(/[\\/]/).slice(-3).join(' / ');
const draw=html=>{$('canvas').innerHTML=html;};
const call=async(op,a={})=>{const r=await qm.run(op,a);if(r?.error)throw Error(r.error);return r};
let cfg={cards:[],roots:[],folders:[]},card='',tab='test',sub='play',active=false,account='',toastTimer;
let sync=null,backup='',record=null,inspection=null,comparison=[];
const current=()=>cfg.cards.find(c=>c.dir===card);
const arg=()=>({card});
function requireCard() {if (!current()) throw Error('请先在窗口顶部选择角色卡，或添加含 card.json 的目录。');return current()}
const target=c=>c?.target==='trial'?'试验卡':c?.id?'自有卡':'本地卡';
const date=(id,full=false)=>{
  const x=String(id||'').match(/_(\d{4})(\d\d)(\d\d)(\d\d)(\d\d)(\d\d)/);
  const d=x?new Date(Date.UTC(+x[1],+x[2]-1,+x[3],+x[4],+x[5],+x[6])):new Date(id);
  if (Number.isNaN(+d)) return String(id||'');
  const pad=n=>String(n).padStart(2,'0');
  return `${full?d.getFullYear()+'-':''}${pad(d.getMonth()+1)}-${pad(d.getDate())}  ${pad(d.getHours())}:${pad(d.getMinutes())}`;
};
function msg(text,bad=false) {
  $('activity').innerHTML=ic(bad?'circle-alert':active?'loader-circle':'circle-check');
  $('status').textContent=text;$('status').className=bad?'error':'';$('status').title=text;
}
function notify(message) {
  clearTimeout(toastTimer);
  $('toast').innerHTML=ic('check')+esc(message);$('toast').hidden=false;
  toastTimer=setTimeout(()=>{$('toast').hidden=true},2600);
}
async function copyText(text,label='已复制到剪贴板') {
  if (!String(text||'').trim()) throw Error('没有可复制的内容。');
  try {await call('copy',{text});notify(label)}
  catch {await modal('系统剪贴板不可用，按 Ctrl+C 手动复制',`<textarea id="fallback" readonly rows="10">${esc(text)}</textarea>`,'关闭','',{setup:()=>$('fallback').select()})}
}
function modal(title,html,yes='确认',no='取消',options={}) {
  const el=$('modal');
  $('mt').textContent=title;$('mc').innerHTML=html;$('mc').scrollTop=0;
  $('ok').textContent=yes;$('ok').disabled=false;$('ok').className=options.danger?'danger-fill':'primary';
  $('no').hidden=!no;$('no').textContent=no;$('modalInfo').textContent=options.info||'';
  el.returnValue='';el.className=options.size||'';
  $('close').onclick=$('no').onclick=()=>el.close('');
  $('ok').onclick=()=>el.close('ok');
  el.onkeydown=e=>{
    if (e.key==='Enter'&&!e.isComposing&&e.target.matches('input:not([type=checkbox])')&&options.enter) {
      e.preventDefault();$('ok').click();
    }
  };
  el.showModal();
  if(options.focus) $(options.focus)?.focus();
  options.setup?.();
  return new Promise(resolve=>{el.onclose=()=>resolve(el.returnValue==='ok')});
}
async function ask(title,text,initial='') {
  const ok=await modal(title,field(text,`<input id="ans" value="${esc(initial)}">`),'确认','取消',{focus:'ans',enter:true,setup:()=>$('ans').select()});
  return ok?$('ans').value.trim():'';
}
const confirmOp=(title,text,yes='确认',danger=false)=>modal(title,`<div class="prose">${esc(text)}</div>`,yes,'取消',{danger});
const textBox=(title,t)=>modal(title,`<pre>${esc(typeof t==='string'?t:JSON.stringify(t,null,2))}</pre>`,'关闭','',{size:'large'});
function rich(t) {
  return esc(t).split('\n').map(s=>s.startsWith('# ')?`<h3>${s.slice(2)}</h3>`:s.startsWith('## ')?`<h4>${s.slice(3)}</h4>`:
    s.startsWith('&gt; ')?`<blockquote>${s.slice(5)}</blockquote>`:s.startsWith('![')?'':`<p class="${s.startsWith('|')?'mono':''}">${s.replace(/\*\*(.*?)\*\*/g,'<b>$1</b>')}</p>`).join('');
}
const navs=[
  ['test','flask-conical','自动测卡','测试与评测'],['log','notebook-pen','剧情评测'],['reports','chart-no-axes-combined','测试报告'],
  ['media','images','我的图床','创作工具'],['sync','arrow-left-right','卡片同步'],['backups','history','历史备份'],
  ['ai-tools','bot','AI 协作','助手'],['settings','settings-2','工作区设置']
];
function chrome() {
  $('nav').innerHTML=navs.map(([id,icon,title,group])=>(group?`<div class="caption">${group}</div>`:'')+
    btn('nav',icon,title,id===tab?'on':'',id)).join('');
  $('nav').querySelector('.on')?.setAttribute('aria-current','page');
  $('account').innerHTML=`<button class="account-control" data-act="nav" data-v="settings" title="账号与授权">
    ${ic('circle-user-round')}<span class="text">${esc(account||'绮梦社账号')}<small>${account?'已连接':'检查授权或登录'}</small></span>${ic('chevron-right')}</button>`;
  const c=current();
  $('current').innerHTML=`<span class="context-icon">${ic('library-big')}</span>
    <button type="button" id="card" data-act="choose-card" title="${esc(c?.dir||'查找角色卡 · Ctrl+K')}">
    <span>${esc(c?.name||'选择角色卡')}</span>${ic('chevron-down')}</button>${c?pill(target(c)):'<kbd>Ctrl K</kbd>'}`;
  $('tools').innerHTML=(c?btn('open','folder-open','','',card,'打开当前角色卡目录'):'')+
    btn('rescan','refresh-cw','','','','重新扫描角色卡')+btn('root','folder-plus','添加目录');
  $('version').textContent=`绮梦助手 ${cfg.appVersion||''}   ·   ${cfg.version?'Hearthroom '+cfg.version:'未检测到 Hearthroom CLI'}`;
}
function resetCard(value) {
  card=value;sync=null;backup='';record=null;comparison=[];inspection=null;
}
async function chooseCard() {
  let choice=card;
  const ok=await modal('选择角色卡',`<div class="searchbox">${ic('search')}<input id="find-card" aria-label="搜索角色卡" placeholder="搜索卡名、目录或卡号"></div>
    <div id="card-list" class="picker"></div>`,'使用所选项','取消',{focus:'find-card',setup:()=>{
    const update=()=>{
      const q=$('find-card').value.trim().toLowerCase();
      const items=cfg.cards.filter(x=>[x.name,x.dir,x.id].join(' ').toLowerCase().includes(q));
      const row=(c={dir:'',name:'不关联角色卡'})=>`<button class="pick ${choice===c.dir?'chosen':''}" data-dir="${esc(c.dir)}">
        ${ic(c.dir?'book-open':'notebook-pen')}<span class="text"><b>${esc(c.name)}</b><small>${esc(c.dir||'独立评测，报告保存到助手的本地目录')}</small></span>${c.dir?pill(target(c)):''}${ic(choice===c.dir?'circle-check':'circle')}</button>`;
      $('card-list').innerHTML=(!q?row():'')+items.map(row).join('')+
        (!items.length?empty('folder-search','没有找到角色卡','可在窗口顶部添加含 card.json 的目录。'):'');
      $('modalInfo').textContent=`找到 ${items.length} 张卡`;
    };
    $('find-card').oninput=update;
    $('find-card').onkeydown=e=>{if (e.key==='Enter'&&!e.isComposing) $('card-list').querySelector('button')?.click()};
    $('card-list').onclick=e=>{const b=e.target.closest('[data-dir]');if (b){choice=b.dataset.dir;$('ok').click()}};
    update();$('card-list').querySelector('.chosen')?.scrollIntoView({block:'nearest'});
  }});
  if (ok&&card!==choice) {
    await call('select-card',{card:choice});resetCard(choice);cfg.activeCard=choice;
    await render();
  }
}
async function init() {
  const prior=cfg.appVersion?card:null;
  cfg=await call('init');
  const select=prior??cfg.activeCard??'';
  resetCard(cfg.cards.some(c=>c.dir===select)?select:'');
  return render();
}
async function render() {
  chrome();$('page').scrollTop=0;
  switch(tab) {
    case 'test':return test();
    case 'log':return review();
    case 'reports':return reportList();
    case 'media':return mediaView();
    case 'settings':return settingsView();
    case 'ai-tools':return aiTools();
    case 'sync':return syncView();
    case 'backups':return backups();
  }
}
