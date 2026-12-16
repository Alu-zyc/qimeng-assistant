'use strict';
const cp=require('node:child_process'),fs=require('node:fs'),p=require('node:path'),crypto=require('node:crypto');
const {root,out,build,version}=require('./package.cjs');
const run=args=>cp.execFileSync(process.execPath,args,{cwd:root,windowsHide:true,timeout:220000,stdio:'inherit'});
// Explicit UTF-8 names and forward slashes work across Windows display languages.
function zipDirectory(folder,zipPath) {
  const script=String.raw`
$ErrorActionPreference='Stop'
Add-Type -AssemblyName System.IO.Compression
Add-Type -AssemblyName System.IO.Compression.FileSystem
$source=$env:QM_BUILD_ROOT
$prefix=[IO.Path]::GetDirectoryName($source).Length+1
$files=Get-ChildItem -LiteralPath $source -File -Recurse -Force | Sort-Object FullName
$archive=[IO.Compression.ZipFile]::Open($env:QM_ZIP_PATH,[IO.Compression.ZipArchiveMode]::Create,[Text.Encoding]::UTF8)
$hashes=@{}
try {
  foreach($f in $files) {
    $name=$f.FullName.Substring($prefix).Replace('\','/')
    $hashes[$name]=(Get-FileHash -LiteralPath $f.FullName -Algorithm SHA256).Hash
    [void][IO.Compression.ZipFileExtensions]::CreateEntryFromFile($archive,$f.FullName,$name,[IO.Compression.CompressionLevel]::Optimal)
  }
} finally { $archive.Dispose() }
$archive=[IO.Compression.ZipFile]::OpenRead($env:QM_ZIP_PATH)
$sha=[Security.Cryptography.SHA256]::Create()
try {
  foreach($entry in $archive.Entries) {
    $inputFile=$entry.Open()
    try { $digest=[BitConverter]::ToString($sha.ComputeHash($inputFile)).Replace('-','') }
    finally { $inputFile.Dispose() }
    if ($hashes[$entry.FullName] -ne $digest) { throw 'ZIP hash mismatch' }
    $hashes.Remove($entry.FullName)
  }
  if ($hashes.Count -ne 0) { throw 'Missing entries in ZIP' }
} finally { $sha.Dispose(); $archive.Dispose() }
`;
  cp.execFileSync('powershell.exe',['-NoProfile','-NonInteractive','-Command',script],{
    cwd:root,env:{...process.env,QM_BUILD_ROOT:folder,QM_ZIP_PATH:zipPath},
    stdio:'inherit',windowsHide:true,timeout:180000
  });
}
const stamp=new Date().toISOString().replace(/\D/g,'').slice(0,17);
const tmp=p.join(root,'dist','.release-'+stamp);
const backup=p.join(root,'原版备份','发行版-'+stamp);
const bundle=p.resolve(out,'../绮梦助手-'+version+'-win64.zip');
const tmpZip=p.join(tmp,p.basename(bundle));
const tests=fs.readdirSync(p.join(root,'test')).filter(x=>x.endsWith('.test.cjs')).map(x=>p.join('test',x));
run(['--test','--test-reporter=spec',...tests]);
run(['tools/smoke.cjs']);
const built=build(p.join(tmp,p.basename(out)));
run(['tools/verify.cjs','--target',built,'--replay']);
const entries=fs.readdirSync(built,{recursive:true});
const blocked=entries.filter(x=>/(^|[\\/])(\.hearthroom|settings\.json|test-output|state\.json|测试报告|data|原版备份|\.git|interactive\.json)([\\/]|$)/i.test(x));
if(blocked.length)throw Error('发现不应分发的文件');
for(const file of ['绮梦助手.exe','qm.cmd','使用说明.md','resources/app/src/ui/index.html','resources/app/src/shared.js',
  'resources/app/src/ui/reports.js','resources/app/src/quick.cjs','resources/app/assets/hills.svg','resources/app/src/main.cjs']){
  if(!fs.existsSync(p.join(built,file)))throw Error('发行文件缺失 '+file);
}
zipDirectory(built,tmpZip);
const hash=crypto.createHash('sha256').update(fs.readFileSync(tmpZip)).digest('hex');
fs.mkdirSync(backup,{recursive:true});
const moves=[];
function move(from,to){fs.renameSync(from,to);moves.push([from,to])}
try {
  if(fs.existsSync(out))move(out,p.join(backup,p.basename(out)));
  if(fs.existsSync(bundle))move(bundle,p.join(backup,p.basename(bundle)));
  move(built,out);move(tmpZip,bundle);
} catch(e) {
  for(const [from,to] of moves.reverse())fs.renameSync(to,from);
  throw e;
}
fs.rmdirSync(tmp);
console.log('Previous release:',backup);
console.log('Release:',p.join(out,'绮梦助手.exe'));
console.log('Archive:',bundle,fs.statSync(bundle).size,'SHA256',hash);
