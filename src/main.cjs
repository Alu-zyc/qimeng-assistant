'use strict';
const {app,BrowserWindow,dialog,ipcMain,shell,clipboard}=require('electron');
const {p,fs,read,ensure,home,settings,configure,scan,message,safeURL,under,getCard}=require('./core.cjs');
const {perform}=require('./service.cjs');
app.setName('绮梦助手');
const userData=p.join(home,process.argv.includes('--qm-audit')?'audit-'+process.pid:'desktop');
fs.mkdirSync(userData,{recursive:true});
app.setPath('userData',userData);
app.setPath('sessionData',userData);
app.setAppUserModelId('qimeng.assistant.oss');
const worker=process.argv.indexOf('--qm-audit');const smoke=!app.isPackaged&&process.argv.includes('--smoke');
const readInput=path=>require('./shared.js').decodeText(fs.readFileSync(path));
let win,cancel=false,playing=false;const known=new Set();
async function request(e,op,a){
  try{
    ensure(e.sender===win.webContents&&e.senderFrame===win.webContents.mainFrame,'未授权的窗口');
    if(smoke){const intercepted=await require('../tools/smoke.cjs').mock(op,a);if(intercepted!==undefined)return intercepted}
    if(op==='pick-root'){const r=await dialog.showOpenDialog(win,{properties:['openDirectory']});if(!r.canceled)configure({roots:[...new Set([...settings().roots,r.filePaths[0]])]});return r.canceled?false:true}
    if(op==='pick-log'||op==='pick-media'){const r=await dialog.showOpenDialog(win,{properties:op==='pick-log'?['openFile']:['openFile','multiSelections'],filters:[{name:op==='pick-log'?'聊天记录':'素材',extensions:op==='pick-log'?['json','jsonl','txt','md']:['png','webp','jpg','jpeg','gif','avif','mp3','wav','m4a','ogg','mp4','webm','ttf','woff','woff2','otf']}]});return r.canceled?null:op==='pick-log'?readInput(r.filePaths[0]):r.filePaths}
    if(op==='copy'){ensure(typeof a.text==='string'&&a.text.length,'没有可复制的内容');clipboard.writeText(a.text);return true}
    if(op==='pick-script'){
      const r=await dialog.showOpenDialog(win,{properties:['openFile'],filters:[{name:'测试剧本',extensions:['json','txt','md']}]});
      return r.canceled?null:require('./shared.js').parseScript(readInput(r.filePaths[0]));
    }
    if(op==='export-script'){
      const lines=require('./shared.js').parseScript(JSON.stringify(a.script));
      const r=await dialog.showSaveDialog(win,{title:'导出自动测卡剧本',defaultPath:'测卡剧本.json',filters:[{name:'JSON',extensions:['json']}]});
      if (r.canceled) return null;
      ensure(/\.json$/i.test(r.filePath),'请使用 .json 扩展名。');
      require('./core.cjs').write(r.filePath,lines);return r.filePath;
    }
    if(op==='external'){const u=safeURL(a.url);ensure(u,'不是安全的 HTTPS 链接');return shell.openExternal(u)}
    if(op==='open'){ensure(known.has(a.path)&&fs.statSync(a.path).isDirectory(),'目录未登记');const err=await shell.openPath(a.path);ensure(!err,err);return true}
    if(op==='stop'){cancel=true;return true}
    if(a.card)ensure(known.has(a.card),'请重新扫描目录');
    if(op==='play'){ensure(!playing,'正在测试');playing=true;cancel=false}
    let data;
    try{data=await perform(op,a,{progress:s=>win.webContents.send('progress',s),cancelled:()=>cancel})}finally{if(op==='play')playing=false}
    if(op==='init'||op==='cards')for(const c of data.cards)known.add(c.dir);
    if(['audit','report','play','review','quick','history-chat','backup'].includes(op)&&data.dir){known.add(data.dir);if(Array.isArray(data.results))for(const r of data.results){if(/^\d+x\d+\.png$/.test(r.screenshot)&&fs.existsSync(under(data.dir,r.screenshot)))r.img='data:image/png;base64,'+fs.readFileSync(under(data.dir,r.screenshot)).toString('base64')}}
    if(op==='history'){const root=require('./sync.cjs').backupRoot(getCard(a.card));data=data.map(name=>{const path=under(root,name);known.add(path);return {name,path}})}
    return data;
  }catch(e){return {error:message(e)}}
}
app.whenReady().then(async()=>{
  if(worker!==-1){try{console.log(JSON.stringify(await require('./cli.cjs').main(process.argv.slice(worker+1))))}catch(e){console.log(JSON.stringify({error:message(e)}))}app.quit();return}
  if(!smoke&&!app.requestSingleInstanceLock()){app.quit();return}app.on('second-instance',()=>{win.restore();win.focus()});
  win=new BrowserWindow({show:!smoke,width:1360,height:910,minWidth:900,minHeight:620,autoHideMenuBar:true,backgroundColor:'#f5f7f8',icon:p.join(__dirname,'../assets/icon.png'),webPreferences:{sandbox:true,nodeIntegration:false,contextIsolation:true,preload:p.join(__dirname,'preload.cjs')}});
  win.webContents.setWindowOpenHandler(()=>({action:'deny'}));win.webContents.on('will-navigate',e=>e.preventDefault());win.webContents.session.setPermissionRequestHandler((a,b,c)=>c(false));
  win.on('close',e=>{if(playing){cancel=true;e.preventDefault();dialog.showMessageBox(win,{message:'已请求停止，请等当前轮结算后关闭。'})}});
  if(smoke)require('../tools/smoke.cjs').before(win);
  ipcMain.handle('qm',request);await win.loadFile(p.join(__dirname,'ui/index.html'));
  if(smoke)await require('../tools/smoke.cjs').drive(win);
}).catch(e=>{console.error(e);app.exit(1)});
app.on('window-all-closed',()=>{if(worker===-1)app.quit()});
