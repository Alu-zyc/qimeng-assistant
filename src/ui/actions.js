'use strict';
const reportOps=new Set('drop-log mode clear-log sample import review report compare reportTab model-detail parent metric reset-filter mark-keep mark-skip more-hits more-rounds jump round-hits copy-turn copy-plot copy-md copy-fixes packet ai replay reuse zoom-shot'.split(' '));
const mediaOps=new Set('select unpick copy-selected copy-all picked images-page pick-page clear-media pick-uploads media-zoom send folder refresh search prev next move del'.split(' '));
const workspaceOps=new Set('copy-command copy-task validate render bind backup local all restore diff line push pull'.split(' '));
async function connect(resume=false) {
  msg(resume?'等待系统浏览器授权…':'正在检查 Hearthroom 授权…');
  try {
    const a=await call(resume?'resume':'status');
    if (resume||account&&account!==a.name) {
      resetLibrary();models=[];balance=null;selectedModels=[];sync=null;backup='';
    }
    account=a.name;
    await render();notify('已连接绮梦社');
  } catch(e) {account='';chrome();if(tab==='settings')settingsView();throw e}
}
async function action(id,v) {
  switch(id) {
    case 'nav':
      tab=v;
      if (tab==='reports') {reportSearch='';reportKind='';record=null;parentReport=null;comparison=[]}
      await render();
      if (tab==='media'&&!mediaLoading&&!mediaLoaded&&!loadError&&cfg.version) return fetchMedia();
      return;
    case 'choose-card':return chooseCard();
    case 'root':
      if(await call('pick-root')) {
        await init();
        if(cfg.cards.length) await chooseCard();else notify('尚未找到含 card.json 的目录');
      }return;
    case 'remove-root':
      if(await confirmOp('移出工作区',cfg.roots[v]+'\n只移出扫描列表，原文件会保留。','移出')) {
        await call('roots',{roots:cfg.roots.filter((_,i)=>i!==+v)});return init();
      }return;
    case 'rescan':await init();notify(`已找到 ${cfg.cards.length} 张角色卡`);return;
    case 'login':{
      const r=await call('login');
      if(r.url)await call('external',{url:r.url});
      if(!await confirmOp('设备授权',`在绮梦社确认授权　${r.code}\n${r.url}\n请勿将授权码发给他人。`,'已授权'))return;
      return connect(true);
    }
    case 'resume':return connect(true);
    case 'status':return connect();
    case 'open':return call('open',{path:v});
    case 'external':return call('external',{url:v});
    case 'copy':return copyText(v,'已复制直链');
  }
  if(reportOps.has(id))return reportAction(id,v);
  if(mediaOps.has(id))return mediaAction(id,v);
  if(workspaceOps.has(id))return workspaceAction(id,v);
  return benchAction(id,v);
}
async function dispatch(id,v='') {
  if(id==='stop'&&playProgress) {
    await call('stop');playProgress.stop=true;
    progressUI({...playProgress,text:'已请求停止，正在等待当前操作结束'});return;
  }
  if(active)return;
  active=true;document.body.classList.add('busy');msg('处理中…');
  let error='';
  try {await action(id,v)}
  catch(e) {
    error=e.message||String(e);msg(error,true);
    const detail=/invalid_client|未登录|not logged|unauthorized/i.test(error)?'\n\n请到「工作区设置」检查授权，必要时重新连接。离线评测可继续使用。':'';
    if($('modal').open)$('modal').close('');
    await textBox('操作未完成',error+detail);
  } finally {
    active=false;document.body.classList.remove('busy');
    msg(error||((tab==='media'&&loadError)?'图床读取失败':card?'当前卡 · '+current()?.name:'本地工作区'),!!error||!!(tab==='media'&&loadError));
  }
}
document.addEventListener('error',e=>{
  const img=e.target;
  if(img.matches?.('.tile-pick img')&&img.nextElementSibling?.classList.contains('broken')){
    img.hidden=true;img.nextElementSibling.hidden=false;
  }
},true);
document.addEventListener('click',e=>{
  const button=e.target.closest('[data-act]');
  if(button&&!button.disabled)return dispatch(button.dataset.act,button.dataset.v);
  const tile=e.target.closest('[data-media]');
  if(tile&&!active)tapMedia(+tile.dataset.media,e.shiftKey);
});
document.addEventListener('input',e=>{
  const t=e.target;
  if(active)return;
  if(t.dataset.turn!=null){script[+t.dataset.turn]=t.value;dirty=true;refreshBudget()}
  if(t.dataset.cost){cost[t.dataset.cost]=t.value;refreshBudget()}
  switch(t.id) {
    case 'log':log=t.value;$('log-size').textContent=log.trim().length.toLocaleString()+' 字符';break;
    case 'log-title':logTitle=t.value;break;
    case 'words':words=t.value;break;
    case 'clicks':clicks=t.value;break;
    case 'dest':dest=t.value;break;
    case 'hit-search':query=t.value;limit=32;updateHits();break;
    case 'report-search':reportSearch=t.value;reportListRows();break;
  }
});
document.addEventListener('change',e=>{
  const t=e.target;
  if(active)return;
  switch(t.id) {
    case 'preset':return dispatch('preset',t.value);
    case 'recall':cost.recall=t.checked;return;
    case 'visible':showAudit=t.checked;return;
    case 'format':format=t.value;return updateSelection();
    case 'pick-page':return dispatch('pick-page',t.checked);
    case 'media-kind':return dispatch('search');
    case 'mark-filter':markFilter=t.value;limit=32;return updateHits();
    case 'report-kind':reportKind=t.value;return reportListRows();
    case 'go-round':return jumpRound(+t.value);
    case 'all':document.querySelectorAll('[data-key]').forEach(x=>x.checked=t.checked);return;
  }
  if(t.dataset.compare) {
    comparison=t.checked?[...new Set([...comparison,t.dataset.compare])]:comparison.filter(id=>id!==t.dataset.compare);
    reportListRows();
  }
  if(t.dataset.key!=null){
    const total=document.querySelectorAll('[data-key]').length;
    const checked=document.querySelectorAll('[data-key]:checked').length;
    $('all').checked=checked===total;$('all').indeterminate=checked>0&&checked<total;
  }
});
document.addEventListener('keydown',e=>{
  if(e.isComposing||$('modal').open)return;
  if(active){if(!['Control','c','C'].includes(e.key)&&e.target.dataset.act!=='stop')e.preventDefault();return}
  if(e.key==='Enter'&&e.target.id==='search'){e.preventDefault();dispatch('search');return}
  if (!e.ctrlKey||e.altKey||e.metaKey) return;
  const key=e.key.toLowerCase();
  if(key==='k'){e.preventDefault();dispatch('choose-card')}
  if(key==='s'&&tab==='test'&&sub==='play'){e.preventDefault();dispatch('save')}
  if(key==='enter'&&tab==='log'){e.preventDefault();dispatch('review')}
});
document.addEventListener('dragover',e=>{e.preventDefault();if(tab==='media')$('upload-panel')?.classList.add('hover');if(tab==='log')$('log')?.classList.add('hover')});
document.addEventListener('dragleave',e=>{if(!e.relatedTarget){$('upload-panel')?.classList.remove('hover');$('log')?.classList.remove('hover')}});
document.addEventListener('drop',e=>{
  e.preventDefault();$('upload-panel')?.classList.remove('hover');
  $('log')?.classList.remove('hover');
  if(tab==='media'&&!active)queueFiles(qm.drop(e.dataTransfer.files));
  if(tab==='log'&&!active&&e.dataTransfer.files.length)dispatch('drop-log',Array.from(e.dataTransfer.files));
});
init().then(()=>msg(card?'当前卡 · '+current()?.name:'本地工作区')).catch(e=>{msg(e.message,true);draw(empty('circle-alert','工作区初始化失败',e.message,btn('rescan','refresh-cw','重新扫描')))});
