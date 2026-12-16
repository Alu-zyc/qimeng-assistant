'use strict';
const fs=require('node:fs'), p=require('node:path'), os=require('node:os'), crypto=require('node:crypto');
const {execFile,spawn}=require('node:child_process');
// The public build starts with its own empty workspace. Tests use a temporary profile.
const home=process.env.QM_DATA_DIR ? p.resolve(process.env.QM_DATA_DIR)
  : p.join(process.env.LOCALAPPDATA||os.homedir(),'QimengAssistant-OSS');
const installed=p.join(process.env.LOCALAPPDATA||os.homedir(),'Programs','hearthroom','hearthroom.exe');
const bin=fs.existsSync(installed)?installed:'hearthroom.exe';
const mkdir=d=>(fs.mkdirSync(d,{recursive:true}),d);
const uid=()=>new Date().toISOString().replace(/[-:T.Z]/g,'').slice(0,14)+'-'+crypto.randomBytes(4).toString('hex');
const sha=v=>crypto.createHash('sha256').update(v).digest('hex');
const read=f=>fs.readFileSync(f,'utf8').replace(/^\uFEFF/,'');
const json=(f,def)=>fs.existsSync(f)?JSON.parse(read(f)):def;
function ensure(t,s){if(!t) throw new Error(s)}
function atomic(f,data){mkdir(p.dirname(f));const tmp=f+'.'+uid()+'.tmp';fs.writeFileSync(tmp,data,{flag:'wx'});fs.renameSync(tmp,f)}
const write=(f,o)=>atomic(f,JSON.stringify(o,null,2)+'\n');
const validId=id=>{ensure(/^\d{1,23}$/.test(String(id)),'无效的角色卡 ID');return String(id)};
function under(dir,...parts){const file=p.resolve(dir,...parts), rel=p.relative(dir,file);ensure(rel&&!rel.startsWith('..')&&!p.isAbsolute(rel),'超出工作目录');let cur=dir;for(const seg of rel.split(p.sep)) {cur=p.join(cur,seg);if(fs.existsSync(cur))ensure(!fs.lstatSync(cur).isSymbolicLink(),'不处理符号链接：'+seg)}return file}
function parseOutput(txt){
  const raw=txt.replace(/^\uFEFF/,'').trim();
  try{return JSON.parse(raw)}catch{}
  // play writes one compact event per line, then a pretty-printed result.
  const lines=raw.split(/\r?\n/);let n=0;
  for(;n<lines.length-1;n++) {try{const x=JSON.parse(lines[n]);if(!x.event)break}catch{break}}
  try{return JSON.parse(lines.slice(n).join('\n'))}catch{throw new Error('CLI 未返回完整 JSON，未自动重试。')}
}
function message(e){return String(e?.detail?.detail?.message||e?.detail?.message||e?.error||e?.message||'CLI 返回错误').replace(/(Bearer |token[=: ]+)[^\s,]+/ig,'$1***').slice(0,450)}
function run(args,timeout=90000,{keepFindings=false}={}){return new Promise((resolve,reject)=>{
  execFile(bin,[...args.map(String),'--json'],{cwd:os.tmpdir(),windowsHide:true,maxBuffer:64*1024*1024,timeout},(err,out,stderr)=>{
    let obj;try{obj=parseOutput(out||stderr)}catch(e){return reject(err?new Error(err.code==='ENOENT'?'未安装 Hearthroom CLI':err.killed?'CLI 超时，操作结果待核对，请勿重发。':`CLI 退出 ${err.code}：${message({message:stderr})}`):e)}
    if(keepFindings && err?.code===1 && Array.isArray(obj?.findings) && !obj.error) return resolve({...obj,checkFailed:true});
    if(err||obj?.error){const reason=obj?.detail?.code==='invalid_client'?'Hearthroom 授权无效 (invalid_client)，请检查 CLI 版本并重新连接。':(Array.isArray(obj?.findings)&&obj.findings.filter(x=>x.level==='error').map(x=>[x.where,x.msg].filter(Boolean).join(' · ')).join('；'))||(Array.isArray(obj?.blockers)&&obj.blockers.map(x=>x.message||x.msg||x).join('；'))||obj?.result?.error||message(obj);return reject(new Error(message({message:reason})))}
    resolve(obj);
  });
})}
const settingsFile=p.join(home,'settings.json');
function settings(){
  return {roots:[],bindings:{},folders:[],scripts:{},...json(settingsFile,{})};
}
function configure(patch){const v={...settings(),...patch};write(settingsFile,v);return v}
function card(dir){const manifest=json(p.join(dir,'card.json')),state=json(p.join(dir,'.hearthroom','state.json'),{});ensure(manifest?.name,'目录内缺少有效的 card.json');const id=String(state.roleId||settings().bindings?.[dir]||'');return {name:String(manifest.name),dir,id,linked:!!state.roleId,type:manifest.type||'story',language:manifest.language||'',target:state.target||(id?'owned':'local')}}
function scan(roots=settings().roots){const found=[],seen=new Set(),errors=[];
  function walk(dir,depth){if(depth>10||seen.has(dir.toLowerCase()))return;seen.add(dir.toLowerCase());
    try{if(fs.lstatSync(dir).isSymbolicLink())return;
      if(fs.existsSync(p.join(dir,'card.json'))){found.push(card(dir));return}
      for(const e of fs.readdirSync(dir,{withFileTypes:true}))if(e.isDirectory()&&!e.isSymbolicLink()&&!/^(?:\.|_|node_modules$|dist$|assets$|preview$|测试报告|绮梦助手$|.*备份|backup|测试$)/i.test(e.name))walk(p.join(dir,e.name),depth+1);
    }catch(e){errors.push({dir,error:message(e)})}
  }
  for(const r of roots)walk(p.resolve(r),0);return {cards:found,errors};
}
function getCard(q){if(q&&p.isAbsolute(q)&&fs.existsSync(q))return card(fs.realpathSync(q));const matches=scan().cards.filter(c=>q&&(q===c.name||q===c.id));ensure(matches.length===1,'未找到唯一的卡，请指定卡目录绝对路径');return matches[0]}
function safeURL(x){try{const u=new URL(x);if(u.protocol==='https:'&&!u.username&&!u.password)return u.href}catch{}return ''}
function folder(s=''){s=s.trim().replaceAll('\\','/').replace(/\/+$/,'');ensure(!s||s.split('/').every(x=>x&&!/^[-.]|[\x00-\x1f:*?"<>|]/.test(x)),'素材路径不合法');return s}
function copy(text){ensure(typeof text==='string'&&text.length>0,'没有可复制的内容');return new Promise((ok,fail)=>{
  const ps=spawn(p.join(process.env.SystemRoot||'C:\\Windows','System32','WindowsPowerShell','v1.0','powershell.exe'),['-NoProfile','-NonInteractive','-Command','[Console]::InputEncoding=[Text.Encoding]::UTF8; Set-Clipboard -Value ([Console]::In.ReadToEnd())'],{windowsHide:true,stdio:['pipe','ignore','ignore']});ps.once('error',fail);ps.stdin.on('error',fail);ps.on('close',code=>code?fail(new Error('系统剪贴板不可用')):ok(true));ps.stdin.end(text);
})}
async function upload(files,opts={},call=run,clip=copy){
  ensure(opts.yes===true,'上传需要明确确认 --yes');ensure(files.length,'未选择文件');const dest=folder(opts.folder),results=[];
  for(const file of files){
    try{const abs=p.resolve(file);ensure(/\.(?:webp|png|jpe?g|gif|avif|mp3|m4a|ogg|wav|mp4|webm|woff2?|ttf|otf)$/i.test(abs)&&fs.lstatSync(abs).isFile(),'不是支持的图片、音视频或字体文件');
      const ext=p.extname(abs),name=p.basename(abs,ext)+(opts.replace?'':'-'+sha(fs.readFileSync(abs)).slice(0,10))+ext;
      const rel=folder([dest,name].filter(Boolean).join('/'));
      const r=await call(['media','upload',abs,'--path',rel],180000);const a=r.uploads?.[0];const url=safeURL(a?.url)||safeURL(a?.servedUrl);
      ensure(url&&!a.error,a?.error||'没有收到有效的 HTTPS 链接，先查图床，不要重复上传');results.push({file,url,name:a.fileName||rel,replaced:!!a.replaced});
    }catch(e){results.push({file,error:message(e)})}
  }
  const urls=results.map(r=>r.url).filter(Boolean);let copied=false,warning='';
  if(opts.copy!==false&&urls.length){try{await clip(urls.join('\r\n'));copied=true}catch(e){warning=message(e)}}
  return {ok:urls.length===files.length,results,urls,copied,warning};
}
function lock(name){const f=p.join(mkdir(p.join(home,'locks')),sha(name)+'.lock');try{fs.writeFileSync(f,''+process.pid,{flag:'wx'})}catch{throw new Error('另一项任务正在运行；异常退出请先确认远端状态，再清理 '+f)}return ()=>fs.unlinkSync(f)}
module.exports={fs,p,home,bin,mkdir,uid,sha,read,json,ensure,atomic,write,validId,under,parseOutput,message,run,settings,configure,card,scan,getCard,safeURL,folder,copy,upload,lock};
