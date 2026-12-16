'use strict';
const {p,fs,home,read,settings,configure,scan,validId,run,write,json,ensure,getCard,folder,upload,safeURL,message}=require('./core.cjs');
const testing=require('./testing.cjs');
const sync=require('./sync.cjs');
const archive=require('./archives.cjs');
const kit=require('./shared.js');
const inspect=require('./inspect.cjs');
async function perform(op,a={},ctx={}){
  const c=a.card?getCard(a.card):null,conf=settings();
  if(['diff','backup','pull','push','bind','history','check','inspect','quick','audit','play','restore-local','validate','render','history-chat'].includes(op))ensure(c,'请先选择角色卡');
  switch(op){
    case 'init':return {...conf,...scan(),appVersion:require('../package.json').version,
      qmPath:fs.existsSync(p.resolve(__dirname,'../qm.cmd'))?p.resolve(__dirname,'../qm.cmd'):p.resolve(__dirname,'../../../qm.cmd'),version:await run(['version'],12000).then(r=>r.version).catch(()=>null)};
    case 'status':{const r=await run(['auth','status']);return {loggedIn:true,name:r.me?.nickName||r.me?.nickname||r.me?.name||'已连接',expiresAt:r.expiresAt}}
    case 'login':{const r=await run(['auth','login','--no-wait','--no-browser']);return {url:safeURL(r.verification_uri),code:r.user_code}}
    case 'resume':await run(['auth','login','--resume'],150000);return perform('status');
    case 'roots':return configure({roots:a.roots.map(x=>fs.realpathSync(x))});
    case 'cards':return scan();
    case 'select-card':configure({activeCard:c?.dir||''});return true;
    case 'templates':return {templates:kit.templates,aims:kit.aims,saved:conf.scripts||{}};
    case 'plan':return testing.previewPlan(a);
    case 'quick':return require('./quick.cjs').quick(c,a);
    case 'inspect':return inspect.inspect(c);
    case 'cloud':return run(['card','list','--page',a.page||1,'--limit',50,...(a.q?['--q='+a.q]:[])]);
    case 'bind':{ensure(a.yes&&(!c.id||c.id===a.id),'不能替换现有绑定，请使用独立的卡目录');const id=validId(a.id);configure({bindings:{...conf.bindings,[c.dir]:id}});return {id}}
    case 'check':return run(['card','check',c.dir],90000,{keepFindings:true});
    case 'validate':case 'render':ensure(c.linked,'在线校验与渲染需要 CLI 已关联的目录。仅在助手里关联的卡号可用于对比和读取会话。');return run(['card',op,c.dir,...(op==='render'?['--opening',a.opening||0]:[])]);
    case 'history-chat':ensure(c.id,'未绑定线上卡');return testing.importLog(c,await run(['play','--role',validId(c.id),'--history','--limit','60']),{source:'近期会话',words:a.words});
    case 'backup':case 'pull':case 'push':case 'diff':return sync.sync(c,{...a,action:op});
    case 'history':return sync.history(c);
    case 'restore-local':{ensure(a.yes&&a.snapshot.startsWith('local_')&&sync.history(c).includes(a.snapshot),'快照无效');const src=require('./core.cjs').under(sync.backupRoot(c),a.snapshot);ensure(json(p.join(src,'snapshot.json')).id===c.id,'快照绑定不一致');const saved=sync.snapshot(c,c.dir,'local');for(const f of Object.keys(sync.catalog(src))){const file=require('./core.cjs').under(src,f);if(fs.existsSync(file))require('./core.cjs').atomic(require('./core.cjs').under(c.dir,f),fs.readFileSync(file))}return {saved}}
    case 'models':return testing.resources();
    case 'audit':return require('./audit.cjs').audit(c,a);
    case 'play':return testing.play(c,a,run,ctx.progress,ctx.cancelled);
    case 'script':{
      const name=String(a.name||'').trim();
      ensure(name&&name.length<=60&&!Object.hasOwn(kit.templates,name)&&!['__proto__','prototype','constructor'].includes(name),'请使用 1 到 60 字的新剧本名称。');
      const script=kit.parseScript(JSON.stringify(a.script));return configure({scripts:{...conf.scripts,[name]:script}}).scripts;
    }
    case 'remove-script':{
      ensure(a.yes===true&&Object.hasOwn(conf.scripts,a.name),'未找到要删除的自定义剧本。');
      const scripts={...conf.scripts};delete scripts[a.name];return configure({scripts}).scripts;
    }
    case 'review':{
      const text=a.single?[{answer:a.text}]:a.text;
      if(a.single)ensure(typeof a.text==='string'&&a.text.trim(),'请先填写一段角色正文。');
      const result=testing.importLog(c,text,{source:a.single?'单段正文':'导入记录',words:a.words,title:a.title});
      return a.compact?require('./review.cjs').compact(result):result;
    }
    case 'reports':return testing.reports(c);
    case 'report':return a.compact?archive.brief(c,a.id,a.modelIndex):archive.readReport(c,a.id,a.modelIndex);
    case 'mark':return archive.mark(c,a);
    case 'brief':{
      const result=archive.readReport(c,a.id,a.modelIndex);
      ensure(result.hits,'请指定一份剧情评测，或用 --model-index 选择模型。');
      return kit.revisionData(result);
    }
    case 'packet':return read(require('./core.cjs').under(testing.reportDir(c,a.id,a.modelIndex),'AI复核.txt'));
    case 'ai':return testing.aiReview(testing.reportDir(c,a.id,a.modelIndex),a.model);
    case 'media':return run(inspect.mediaArgs(a));
    case 'links':return inspect.links(a);
    case 'mkdir':return configure({folders:[...new Set([...conf.folders,folder(a.folder)])]}).folders;
    case 'upload':return upload(a.files,a);
    case 'move':return run(['media','mv',folder(a.from),folder(a.to),...(a.yes===true?['--yes']:[])]);
    case 'delete':ensure(a.yes===true&&/^[\w-]+$/.test(a.id)&&!a.id.startsWith('-'),'缺少删除确认或素材 ID');return run(['media','rm',a.id]);
    default:throw new Error('未知操作：'+op);
  }
}
module.exports={perform};
