'use strict';
const {diffLines}=require('diff');
const {fs,p,under,home,uid,read,sha,ensure,json,atomic,write,mkdir,run,validId,lock}=require('./core.cjs');
const sections={'definition.md':'人设','welcome.md':'开场白','intro.md':'作品介绍','opening.html':'开场页面','card.css':'卡片样式','card.json':'基本信息','lorebook.json':'世界书','rules.json':'显示规则'};
function catalog(dir){const out={...sections},root=under(dir,'openings');if(fs.existsSync(root))for(const e of fs.readdirSync(root,{withFileTypes:true}))if(e.isFile()&&e.name.endsWith('.md'))out['openings/'+e.name]='备选开场 · '+e.name;return out}
const sets={'lorebook.json':'entries','rules.json':'rules'};
function stable(v){if(Array.isArray(v))return v.map(stable);if(v&&typeof v==='object')return Object.fromEntries(Object.keys(v).sort().map(k=>[k,stable(v[k])]));return v}
const repr=v=>v===undefined?'':typeof v==='string'?v:JSON.stringify(stable(v),null,2);
const hash=v=>v===undefined?null:sha(JSON.stringify(stable(v)));
function extract(dir){const parts={};
  for(const [f,label] of Object.entries(catalog(dir))){
    const file=under(dir,f);if(!fs.existsSync(file))continue;
    const item=(k,title,value)=>{ensure(!Object.hasOwn(parts,k),'重名条目无法安全对齐：'+title);parts[k]={file:f,title,value,hash:hash(value)}};
    if(!f.endsWith('json')){item(f,label,read(file).replace(/\r\n/g,'\n'));continue}
    const obj=json(file),key=sets[f];ensure(obj&&typeof obj==='object'&&!Array.isArray(obj),'未知结构：'+f);
    if(!key){for(const [field,val] of Object.entries(obj))item(f+':'+field,label+' · '+field,val);continue}
    const {[key]:array,...rest}=obj;ensure(Array.isArray(array),'未知结构：'+f);item(f+':meta',label+' · 设置',rest);
    const order=[];for(const row of array){const name=row.name||row.id;ensure(name,'条目无名称或编号');const k=f+':row:'+name;order.push(k);item(k,label+' · '+name,row)}item(f+':order',label+' · 顺序',order);
  }return parts;
}
function diff(local,online,base={}){const hashes={},rows=[];
  for(const k of new Set([...Object.keys(local),...Object.keys(online)])){
    const a=local[k],b=online[k],l=a?.hash??null,r=b?.hash??null;
    if(l===r){hashes[k]=l;continue}
    const status=!Object.hasOwn(base,k)?'待确认':l===base[k]?'线上改动':r===base[k]?'本地改动':'双方改动';
    rows.push({key:k,title:(a||b).title,status,local:l,remote:r,lines:diffLines(repr(b?.value)+'\n',repr(a?.value)+'\n',{timeout:1200})?.map(h=>[h.added?'+':h.removed?'-':' ',h.value])||[['-',repr(b?.value)],['+',repr(a?.value)]]});
  }return {rows,hashes,stamp:sha(JSON.stringify(rows.map(({key,local,remote})=>[key,local,remote]))+JSON.stringify(hashes))};
}
function merge(dir,dest,src,keys){const map={...dest};const files=new Set();
  for(const key of keys){ensure(src[key]||dest[key],'失效的差异项');const f=(src[key]||dest[key]).file;files.add(f);
    if(src[key])map[key]=src[key];else {ensure(key.includes(':row:'),'不支持隐式清空文件或基础字段，请先显式清空内容');delete map[key]}}
  const writes=[];for(const f of files){const file=under(dir,f),old=fs.existsSync(file)?read(file):'',newline=old.includes('\r\n')?'\r\n':'\n';let value;
    if(sets[f]){const rows=Object.keys(map).filter(k=>k.startsWith(f+':row:'));const order=[...new Set([...(map[f+':order']?.value||[]),...(src[f+':order']?.value||[]),...rows])].filter(k=>rows.includes(k));
      const arr=order.map(k=>{const v={...map[k].value};if(dest[k]?.value?.id!=null)v.id=dest[k].value.id;return v});
      value={...(map[f+':meta']||src[f+':meta']).value,[sets[f]]:arr};
    }else if(f==='card.json')value=Object.fromEntries(Object.keys(map).filter(k=>k.startsWith(f+':')).map(k=>[k.slice(f.length+1),map[k].value]));else value=map[f].value;
    writes.push([file,(typeof value==='string'?value:JSON.stringify(value,null,2)+'\n').replace(/\r?\n/g,newline)]);
  }for(const [file,text] of writes)atomic(file,text);
}
const baseFile=c=>p.join(home,'bases',sha(c.dir+'|'+c.id)+'.json');
function backupRoot(c){return p.join(c.dir,'原版备份','绮梦助手')}
function snapshot(c,source,side){const dir=mkdir(p.join(backupRoot(c),side+'_'+uid()));for(const f of Object.keys(catalog(source))){const file=under(source,f);if(fs.existsSync(file)){mkdir(p.dirname(p.join(dir,f)));fs.copyFileSync(file,p.join(dir,f))}}write(p.join(dir,'snapshot.json'),{id:c.id,side,time:new Date().toISOString()});return dir}
function history(c){const dir=backupRoot(c);return !fs.existsSync(dir)?[]:fs.readdirSync(dir).filter(x=>/^(local|online)_\d+-[0-9a-f]+$/.test(x)).sort((a,b)=>b.split('_')[1].localeCompare(a.split('_')[1]))}
async function remote(c,call){ensure(c.id&&c.target!=='trial','先绑定自有卡，试验卡不参与正式同步');const d=p.join(home,'stage',uid());mkdir(p.dirname(d));const info=await call(['card','pull',validId(c.id),d]);ensure(!info.warnings?.length&&!info.warning,'线上读取存在警告，已停止');const st=json(p.join(d,'.hearthroom','state.json'));ensure(st?.target==='owned'&&String(st.roleId)===String(c.id),'拉取目标不一致');return d}
async function sync(c,opts={},call=run){const unlock=lock('sync:'+c.id);let tmp;
  try{
    tmp=await remote(c,call);const remoteParts=extract(tmp),local=extract(c.dir),base=json(baseFile(c),{});
    if(opts.action==='backup')return {dir:snapshot(c,tmp,'online')};
    let src=local;if(opts.snapshot){ensure(history(c).includes(opts.snapshot),'无效的历史快照');const old=under(backupRoot(c),opts.snapshot);ensure(json(under(old,'snapshot.json')).id===c.id,'卡片绑定已变更');src=extract(old)}
    const state=diff(src,remoteParts,base);if(!opts.action||opts.action==='diff'){if(!opts.snapshot)write(baseFile(c),{...base,...state.hashes});return state}
    ensure(opts.yes===true&&['push','pull'].includes(opts.action),'写入需要明确确认');ensure(state.stamp===opts.stamp,'版本已经变化，请重新对比');const keys=opts.keys;
    ensure(keys?.length>0&&keys.every(k=>state.rows.some(r=>r.key===k)),'请选择有效差异项');const push=opts.action==='push';ensure(!opts.snapshot||push,'历史快照仅可恢复到线上');
    if(!push&&keys.some(k=>k.startsWith('lorebook.json'))&&fs.existsSync(p.join(c.dir,'worldbook')))throw new Error('存在独立的 worldbook 源文件，请手动合并以免下次构建丢失');
    const deletions=keys.filter(k=>!(push?src:remoteParts)[k]);ensure(!deletions.length||opts.prune===true,'选中项含删除，请明确确认移除');
    const backup=snapshot(c,push?tmp:c.dir,push?'online':'local');
    if(push){
      merge(tmp,remoteParts,src,keys);await call(['card','push',tmp,'--dry-run',...(deletions.length?['--prune']:[])]);
      let check;try{check=await remote(c,call);ensure(!diff(remoteParts,extract(check)).rows.length,'线上已变化，已停止写入')}finally{if(check)cleanup(check)}
      await call(['card','push',tmp,'--validate',...(deletions.length?['--prune']:[])],180000);
    }else merge(c.dir,local,remoteParts,keys);
    let last;try{const after=push?extract(last=await remote(c,call)):remoteParts;const seen=diff(opts.snapshot?src:extract(c.dir),after,base);if(!opts.snapshot)write(baseFile(c),{...base,...seen.hashes});return {backup,remaining:seen.rows.length,unverified:seen.rows.filter(r=>keys.includes(r.key)).map(r=>r.title)}}finally{if(last)cleanup(last)}
  }finally{try{if(tmp)cleanup(tmp)}finally{unlock()}}
}
function cleanup(dir){ensure(p.dirname(dir)===p.join(home,'stage')&&/^\d{14}-[0-9a-f]{8}$/.test(p.basename(dir))&&!fs.lstatSync(dir).isSymbolicLink(),'临时目录异常');fs.rmSync(dir,{recursive:true})}
module.exports={sync,extract,diff,merge,snapshot,history,backupRoot,catalog};
