'use strict';
const fs=require('node:fs'),p=require('node:path');
const root=p.resolve(__dirname,'..');
const out=p.join(root,'dist','绮梦助手-win32-x64');
const artifacts=p.join(root,'test-output');
const {version,devDependencies}=require('../package.json');
const stamp=()=>new Date().toISOString().replace(/\D/g,'').slice(0,17);

// Keep private card files, test fixtures and stray local files out of the portable build.
const appFiles=[
  'src/archives.cjs',
  'src/audit.cjs',
  'src/cli.cjs',
  'src/core.cjs',
  'src/inspect.cjs',
  'src/interactive.cjs',
  'src/main.cjs',
  'src/preload.cjs',
  'src/quick.cjs',
  'src/review.cjs',
  'src/service.cjs',
  'src/shared.js',
  'src/style.cjs',
  'src/sync.cjs',
  'src/testing.cjs',
  'src/ui/actions.js',
  'src/ui/bench.js',
  'src/ui/index.html',
  'src/ui/media.js',
  'src/ui/reports.js',
  'src/ui/ui.css',
  'src/ui/ui.js',
  'src/ui/views.css',
  'src/ui/workspace.js',
  'assets/hills.svg',
  'assets/icon.png',
  'package.json',
  'node_modules/lucide/dist/umd/lucide.min.js',
  'node_modules/lucide/LICENSE',
  'node_modules/diff/package.json',
  'node_modules/diff/LICENSE',
];
const runtimeFiles=[
  'LICENSE','LICENSES.chromium.html','version','icudtl.dat','resources.pak',
  'vk_swiftshader_icd.json','chrome_100_percent.pak','chrome_200_percent.pak',
  'snapshot_blob.bin','v8_context_snapshot.bin','d3dcompiler_47.dll','dxcompiler.dll',
  'electron_wer.dll','ffmpeg.dll','vk_swiftshader.dll','vulkan-1.dll'
];
function copyFile(from,to,name,newName=name) {
  const file=p.join(from,name),dest=p.join(to,newName);
  if(!fs.lstatSync(file).isFile()||fs.realpathSync(file)!==fs.realpathSync(from)+p.sep+p.normalize(name))
    throw Error('只打包指定目录中的常规文件 '+name);
  fs.mkdirSync(p.dirname(dest),{recursive:true});
  fs.copyFileSync(file,dest,fs.constants.COPYFILE_EXCL);
}
function runtime(){
  if (process.platform!=='win32'||process.arch!=='x64')throw Error('需要 Windows x64 和 x64 版 Node.js。');
  const exe=process.env.ELECTRON_DIST?p.resolve(process.env.ELECTRON_DIST,'electron.exe'):require('electron');
  const dir=p.dirname(exe);
  if(fs.readFileSync(p.join(dir,'version'),'utf8').trim()!==devDependencies.electron)
    throw Error('Electron 版本不一致，需要 '+devDependencies.electron);
  return exe;
}
function copyRuntime(target) {
  const dir=p.dirname(runtime());
  copyFile(dir,target,'electron.exe','绮梦助手.exe');
  for(const name of runtimeFiles)copyFile(dir,target,name);
  const langs=fs.readdirSync(p.join(dir,'locales')).filter(f=>/^[a-zA-Z0-9-]+\.pak$/.test(f));
  if(!langs.includes('en-US.pak')||!langs.includes('zh-CN.pak'))throw Error('语言包不完整');
  for(const file of langs)copyFile(dir,target,'locales/'+file);
}
function build(target) {
  if(fs.existsSync(target))throw Error('打包目标已存在，请使用新目录。');
  copyRuntime(target);
  const app=p.join(target,'resources','app');
  for(const f of appFiles)copyFile(root,app,f);
  const lib='node_modules/diff/libcjs';
  for(const name of fs.readdirSync(p.join(root,lib),{recursive:true})){
    if(name==='package.json'||/\.js$/.test(name))copyFile(root,app,p.join(lib,name));
  }
  fs.writeFileSync(p.join(target,'qm.cmd'),'@echo off\r\nnode "%~dp0resources\\app\\src\\cli.cjs" %*\r\nexit /b %errorlevel%\r\n','ascii');
  for(const f of ['使用说明.md','示例剧本.json','THIRD_PARTY.md'])copyFile(root,target,f);
  // Electron's own license stays at the top level as LICENSE.
  if(fs.existsSync(p.join(root,'LICENSE')))copyFile(root,target,'LICENSE','QIMENG-LICENSE.txt');
  return target;
}
function pack() {
  const stage=build(p.join(p.dirname(out),'.qm-stage-'+stamp()));
  const bak=p.join(root,'原版备份','发行版-'+stamp());
  if(fs.existsSync(out)) {
    fs.mkdirSync(p.dirname(bak),{recursive:true});
    fs.renameSync(out,bak);
    console.log('Previous build:',bak);
  }
  try{fs.renameSync(stage,out)}catch(e){
    if(!fs.existsSync(out)&&fs.existsSync(bak))fs.renameSync(bak,out);
    throw e;
  }
  console.log('Built:',p.join(out,'绮梦助手.exe'));
  return out;
}
module.exports={root,artifacts,out,pack,build,runtime,version};
if(require.main===module)pack();
