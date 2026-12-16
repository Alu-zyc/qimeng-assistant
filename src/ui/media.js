'use strict';
let media=[],files=[],dest='',uploads=[],mediaPage=1,searchText='',mediaKind='all',format='url';
let mediaLoading=false,libraryRequest=0,mediaLoaded=false,loadError='',mediaInfo={},lastSelection=-1;
const selected=new Map();
const picked=()=>[...selected.values()];
function resetLibrary() {
  libraryRequest++;mediaLoading=false;
  media=[];uploads=[];selected.clear();lastSelection=-1;mediaPage=1;mediaInfo={};loadError='';mediaLoaded=false;
}
const formatOptions=()=>Object.entries(kit.formats).map(([v,t])=>opt(v,t,v===format)).join('');
function selectionBar() {
  const count=selected.size,full=media.length&&media.every(x=>selected.has(x.url));
  return `<div class="bar tight">
    <label class="inline"><input type="checkbox" id="pick-page" ${full?'checked':''} ${!media.length?'disabled':''}>全选本页</label>
    ${btn('images-page','image','选本页图片','link mini','','只追加本页图片，不清除之前的勾选',!media.some(kit.isImage))}
    <span class="selection-total">已选 <b>${count}</b> 项</span>
    ${btn('clear-media','x','清空','flat mini','','清空所有页面的选择',!count)}
    ${space}${btn('picked','list-ordered','查看顺序','mini','','预览链接并调整顺序',!count)}
    <select id="format" aria-label="复制链接格式">${formatOptions()}</select>
    ${btn('copy-selected','copy',format==='url'?'复制所选链接':'复制所选','primary','','按勾选顺序复制，自动去重',!count)}
  </div>`;
}
function updateSelection() {
  if (!$('selection')) return;
  $('selection').innerHTML=selectionBar();
  const some=media.some(x=>selected.has(x.url));
  $('pick-page').indeterminate=some&&!$('pick-page').checked;
  const order=new Map(picked().map((x,i)=>[x.url,i+1]));
  document.querySelectorAll('[data-media]').forEach(b=>{
    const item=media[+b.dataset.media],index=order.get(item.url),active=!!index;
    const tile=b.closest('.tile');
    tile.classList.toggle('selected',active);b.setAttribute('aria-pressed',String(active));
    b.querySelector('.selection-number').textContent=index||'';
  });
}
function tapMedia(index,shift=false) {
  const item=media[index];if(!item)return;
  const add=!selected.has(item.url);
  const first=shift&&lastSelection!==-1?lastSelection:index;
  const step=first>index?-1:1;
  for(let i=first;;i+=step) {
    if(add)selected.set(media[i].url,media[i]);else selected.delete(media[i].url);
    if(i===index)break;
  }
  lastSelection=index;updateSelection();
}
function mediaTile(m,i) {
  const art=kit.isImage(m)?`<img loading="lazy" decoding="async" referrerpolicy="no-referrer" src="${esc(m.url)}" alt="${esc(m.name)}"><div class="art broken" hidden>${ic('image-off')}<span>缩略图暂不可用</span></div>`:
    `<div class="art">${ic(({video:'film',audio:'music',font:'type'})[m.kind]||'file')}<span>${esc(m.kind||'文件')}</span></div>`;
  return `<article class="box tile">
    <button type="button" class="tile-pick" data-media="${i}" aria-label="选择 ${esc(m.name)}" aria-pressed="false" title="点击勾选，Shift 连选">
      ${art}<span class="selection-number"></span>
    </button>
    <div class="tile-name truncate" title="${esc(m.name)}">${esc(m.name)}</div>
    <div class="bar tight">${btn('copy','copy','','icon',m.url,'复制单条直链')+
      (kit.isImage(m)?btn('media-zoom','zoom-in','','icon',i,'预览图片'):'')+
      btn('external','external-link','','icon',m.url,'在浏览器打开')+space+
      btn('move','pencil','','icon',m.name,'移动或改名')+btn('del','trash-2','','icon danger',i,'删除素材',!m.id)}</div>
    </article>`;
}
function uploadPanel() {
  const good=kit.uniqueMedia(uploads);
  return `<div class="v">
    <div class="bar"><input id="dest" aria-label="上传目录" class="text" list="folders" placeholder="上传目录，例如 新卡/插画（默认根目录）" value="${esc(dest)}">
    <datalist id="folders">${cfg.folders.map(f=>opt(f,f)).join('')}</datalist>${btn('folder','folder-plus','新建目录')+btn('send','upload','上传并复制'+(files.length?' · '+files.length:''),'primary','','',!files.length)}</div>
    ${btn('select','cloud-upload',files.length?'继续添加文件':'选择或拖入多张图片、音视频或字体','drop wide')}
    ${files.length?`<div class="file-queue">${files.map((f,i)=>bar(`<span class="text truncate" title="${esc(f)}">${esc(pathName(f))}</span>`+btn('unpick','x','','icon',i,'移出队列'))).join('')}</div>`:''}
    ${uploads.length?`<div class="stack-small">${sectionTitle('cloud-upload','本次上传',btn('pick-uploads','list-plus','加入所选','mini','','',!good.length)+btn('copy-all','copy','复制成功链接','mini','','',!good.length))}
      <div class="upload-list">${uploads.map(r=>bar(`<div class="text"><b>${esc(r.name||pathName(r.file))}</b><small class="${r.error?'error':''}">${esc(r.url||r.error)}</small></div>`+(r.url?btn('copy','copy','','icon',r.url,'复制链接'):''))).join('')}</div></div>`:''}
    </div>`;
}
function mediaView() {
  const count=mediaInfo.total;
  const pages=count!=null?Math.max(1,Math.ceil(count/60)):null;
  const usage=mediaInfo.usedBytes!=null?` · 已用 ${(mediaInfo.usedBytes/1048576).toFixed(1)} MB${mediaInfo.byteQuota?' / '+(mediaInfo.byteQuota/1048576).toFixed(1)+' MB':''}`:'';
  const top=head('我的图床',btn('move','folder-pen','移动或改名')+btn('refresh','refresh-cw','刷新','','','',mediaLoading)+btn('select','upload','选择文件','primary'),
    '点击缩略图勾选，按住 Shift 可连续选择。翻页和搜索会保留已选顺序。');
  const upload=`<details class="panel upload-area" id="upload-panel" ${files.length||uploads.length?'open':''}>
    <summary>${ic('cloud-upload')} 批量上传 <span class="muted">${files.length?files.length+' 个文件待上传':'拖到此处或选择本地文件'}</span></summary>${uploadPanel()}</details>`;
  const filter=`<div class="bar"><div class="searchbox text">${ic('search')}<input id="search" type="search" aria-label="搜索文件" placeholder="搜索文件名，按 Enter 确认" value="${esc(searchText)}"></div>
    <select id="media-kind" aria-label="素材类型">${Object.entries({all:'全部素材',image:'图片',video:'视频',audio:'音频',font:'字体',code:'代码',data:'数据'}).map(([v,t])=>opt(v,t,v===mediaKind)).join('')}</select>
    ${btn('search','search','搜索','','','',mediaLoading)+space}
    <span class="muted">${count!=null?`共 ${count} 项`:''}${usage}</span>
    ${btn('prev','chevron-left','','icon','','上一页',mediaLoading||mediaPage<=1)}<span>${mediaPage}${pages?' / '+pages:''}</span>${btn('next','chevron-right','','icon','','下一页',mediaLoading||!!loadError||(pages?pages<=mediaPage:media.length<60))}
    </div>`;
  let result=media.length?`<div class="tiles">${media.map(mediaTile).join('')}</div>`:
    `<div class="box">${loadError?
      empty('cloud-off','暂时无法读取素材',loadError,btn('refresh','refresh-cw','重试')+btn('nav','settings-2','检查授权','','settings')):
      mediaLoaded?empty('images','没有匹配的素材','可以更换搜索条件，或从电脑拖入图片。'):
      empty('images','加载我的素材库','通过 Hearthroom 读取图床文件。',btn('refresh','cloud-download','加载素材库','primary'))}</div>`;
  if (mediaInfo.skipped)result=note(`本页有 ${mediaInfo.skipped} 条重复或没有有效 HTTPS 链接的记录，已跳过。`,'info','amber')+result;
  if (mediaLoading)result='<div class="box"><div class="empty"><span class="spin">'+ic('loader-circle')+'</span><h3>正在读取图床…</h3><p>可以先切到其他页面，加载完成会保留结果。</p></div></div>';
  draw(top+`<div class="v">${upload}${filter}<div id="selection">${selectionBar()}</div>${result}</div>`);
  updateSelection();
}
function fetchMedia(page=mediaPage) {
  mediaLoading=true;
  const id=++libraryRequest;
  mediaPage=page;media=[];mediaInfo={};loadError='';
  if(tab==='media')mediaView();
  void loadLibraryPage(page,id);
}
async function loadLibraryPage(page,id) {
  msg('正在读取图床素材…');
  mediaPage=page;lastSelection=-1;
  try {
    const response=await call('media',{q:searchText,page:mediaPage,kind:mediaKind});
    if(id!==libraryRequest)return;
    mediaInfo=kit.library(response);media=mediaInfo.items;mediaLoaded=true;loadError='';
    if (!media.length&&mediaPage>1&&mediaInfo.total!=null&&mediaInfo.total<=(mediaPage-1)*60)
      return fetchMedia(Math.max(1,Math.ceil(mediaInfo.total/60)));
  } catch(e) {if(id!==libraryRequest)return;loadError=e.message;media=[];mediaInfo={};mediaLoaded=false}
  mediaLoading=false;
  if(tab==='media') {
    const pending=$('search')?.value,expanded=$('upload-panel')?.open;
    mediaView();
    if(pending!=null)$('search').value=pending;
    if(expanded)$('upload-panel').open=true;
    $('page').scrollTop=0;
    msg(loadError?'图床读取失败':'图床已更新',!!loadError);
  }
}
async function previewSelected() {
  const list=picked();
  if(!list.length)return;
  let mode=format;
  const ok=await modal('预览并调整复制顺序',`<div class="v">
    <div id="picked-list" class="picked-list"></div>
    <div class="bar"><b>复制格式</b>${space}<select id="preview-format" aria-label="预览格式">${formatOptions()}</select></div>
    <textarea id="link-preview" aria-label="待复制内容" readonly rows="5" class="mono"></textarea>
    </div>`,'按此顺序复制','取消',{size:'large',setup:()=>{
      function refresh() {
        $('picked-list').innerHTML=list.map((m,i)=>`<div class="bar picked-item"><span class="number">${i+1}</span>
          <span class="text truncate" title="${esc(m.name)}">${esc(m.name)}</span>
          <button class="icon" data-up="${i}" title="上移" ${!i?'disabled':''}>${ic('arrow-up')}</button>
          <button class="icon" data-down="${i}" title="下移" ${i===list.length-1?'disabled':''}>${ic('arrow-down')}</button>
          <button class="icon danger" title="移除" data-cut="${i}" ${list.length===1?'disabled':''}>${ic('x')}</button></div>`).join('');
        $('link-preview').value=kit.formatLinks(list,mode);
        $('modalInfo').textContent=`${list.length} 条链接 · 自动去重`;
      }
      $('preview-format').onchange=e=>{mode=e.target.value;refresh()};
      $('picked-list').onclick=e=>{
        const b=e.target.closest('button');if(!b)return;
        if (b.dataset.cut!=null) list.splice(+b.dataset.cut,1);
        else {
          const i=+(b.dataset.up??b.dataset.down),j=i+(b.dataset.up!=null?-1:1);
          if (j<0||j>=list.length) return;
          [list[i],list[j]]=[list[j],list[i]];
        }
        refresh();
      };
      refresh();
    }});
  if(ok){
    selected.clear();list.forEach(m=>selected.set(m.url,m));format=mode;updateSelection();
    await copyText(kit.formatLinks(list,mode),`已按顺序复制 ${list.length} 条链接`);
  }
}

function queueFiles(paths) {
  if(!paths?.length)return;
  files=[...new Set([...files,...paths])];mediaView();$('page').scrollTop=0;
}
async function mediaAction(id,v) {
  switch (id) {
    case 'select':return queueFiles(await call('pick-media'));
    case 'unpick':files.splice(+v,1);return mediaView();
    case 'copy-selected':return copyText(kit.formatLinks(picked(),format),`已复制 ${selected.size} 条${kit.formats[format]}链接`);
    case 'copy-all':return copyText(kit.formatLinks(uploads,format),`已复制 ${kit.uniqueMedia(uploads).length} 条成功链接`);
    case 'picked':return previewSelected();
    case 'images-page':case 'pick-page':
      for (const m of media) {
        if(id==='images-page'&&!kit.isImage(m))continue;
        if(id==='pick-page'&&!v)selected.delete(m.url);else selected.set(m.url,m);
      }
      lastSelection=-1;return updateSelection();
    case 'clear-media':selected.clear();lastSelection=-1;return updateSelection();
    case 'pick-uploads':
      for(const m of kit.uniqueMedia(uploads))selected.set(m.url,m);
      updateSelection();notify(`已选 ${selected.size} 项`);return;
    case 'media-zoom':{
      const m=media[+v];
      if(await modal(m.name,`<img class="heroimg" referrerpolicy="no-referrer" src="${esc(m.url)}" alt="${esc(m.name)}"><small>${esc(m.url)}</small>`,'复制直链','关闭',{size:'wide'}))
        return copyText(m.url);
      return;
    }
    case 'send':{
      if(!files.length)throw Error('请先选择素材。');
      const confirm=await confirmOp('上传素材',`将 ${files.length} 个文件上传到「${dest||'图床根目录'}」，并按 ${kit.formats[format]} 格式复制成功链接。\n\n${files.map(pathName).join('\n')}\n\n若上次结果不明，请先检查图床再操作。`,'上传并复制');
      if(!confirm)return;
      msg(`正在上传 ${files.length} 个文件…`);
      const r=await call('upload',{files,folder:dest,yes:true,copy:false});
      uploads=r.results;files=uploads.filter(x=>x.error).map(x=>x.file);
      const success=kit.uniqueMedia(uploads);
      mediaView();
      if(success.length)await copyText(kit.formatLinks(success,format),`上传成功，已复制 ${success.length} 条链接`);
      if(files.length)await textBox('上传结果',`收到 ${success.length} 条有效链接，${files.length} 项未成功。已保留失败文件，重试前请核对素材库。\n\n`+uploads.filter(x=>x.error).map(x=>pathName(x.file)+' · '+x.error).join('\n'));
      if(success.length&&mediaLoaded)return fetchMedia(1);
      return;
    }
    case 'folder':{
      const name=await ask('新建上传目录','目录会在首次上传时创建',dest);
      if(!name)return;
      cfg.folders=await call('mkdir',{folder:name});dest=name;mediaView();$('upload-panel').open=true;return;
    }
    case 'refresh':case 'search':searchText=$('search').value.trim();mediaKind=$('media-kind').value;return fetchMedia(id==='search'?1:mediaPage);
    case 'prev':return fetchMedia(Math.max(1,mediaPage-1));
    case 'next':return fetchMedia(mediaPage+1);
    case 'move':{
      const from=v||await ask('移动素材','原文件或目录路径');if(!from)return;
      const to=await ask('移动素材','目标完整路径',from);if(!to||from===to)return;
      const impact=await call('move',{from,to});
      if(await confirmOp('移动后原有直链会失效',`${from} → ${to}\n\n请核对受影响的文件与角色卡\n${JSON.stringify(impact,null,2)}`,'确认移动',true)){
        await call('move',{from,to,yes:true});
        // Paths, names and links may all change when a directory is moved.
        selected.clear();uploads=[];return fetchMedia(1);
      }return;
    }
    case 'del':{
      const f=media[v];if(!f?.id)return;
      if(await confirmOp('永久删除素材',f.name+'\n引用此链接的角色卡可能破图。','删除',true)){
        await call('delete',{yes:true,id:f.id});selected.delete(f.url);
        uploads=uploads.filter(x=>kit.asMedia(x)?.url!==f.url);return fetchMedia();
      }return;
    }
  }
}
