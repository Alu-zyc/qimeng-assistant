'use strict';
// End-to-end tests for the Windows bundle. Only generated cards and local checks.
const {root,artifacts,build,out,version}=require('./package.cjs');
const cp=require('node:child_process'),p=require('node:path'),fs=require('node:fs'),assert=require('node:assert/strict');
const folder=p.join(artifacts,'verify-'+Date.now()),card=p.join(folder,'样例角色卡');
const target=process.argv.includes('--target')?p.resolve(process.argv[process.argv.indexOf('--target')+1]):process.argv.includes('--existing')?out:build(p.join(folder,'绮梦助手-win32-x64'));
console.log('Bundle under test:',target);
fs.mkdirSync(p.join(card,'preview'),{recursive:true});
const create=(file,data)=>fs.writeFileSync(p.join(card,file),data,{flag:'wx',encoding:'utf8'});
create('card.json',JSON.stringify({formatVersion:1,name:'雨巷来信',type:'story',language:'zh-Hans',media:{}}));
create('definition.md','你住在石桥旁边，替镇子里的人分拣信件。');
create('welcome.md','邮局门口，少年撑开蓝伞，拿出一封没写地址的信。');
create('preview/replies.md','## 第一段\n他停了一秒，收起纸条。\n\n## 第二段\n“我从没见过那张纸条。”');
function cli(args,options={}) {
  const cmd=options.cmd;
  const b=cp.spawnSync(cmd?process.env.ComSpec||'cmd.exe':process.execPath,
    cmd?['/d','/c','qm.cmd',...args]:[p.join(target,'resources/app/src/cli.cjs'),...args],
    {cwd:target,env:{...process.env,QM_DATA_DIR:p.join(folder,'profile')},encoding:'utf8',input:options.input,windowsHide:true,timeout:155000,maxBuffer:32e6});
  if(b.status!==0)throw Error(b.error?.message||b.stderr?.slice(0,550)||'CLI error '+b.status+' '+b.stdout?.slice(0,250));
  return JSON.parse(b.stdout);
}
assert.equal(cli(['help'],{cmd:true}).version,version);
assert(cli(['test','templates'],{cmd:true}).templates['动作与空间']);
const plan=cli(['test','plan','--model','A,B','--budget','40','--reserve','10','--script','示例剧本.json'],{cmd:true});
assert.equal(plan.requests,8);assert.equal(plan.capacityByReserve,4);
const quick=cli(['test','quick',card,'--compact']);
assert.equal(quick.metrics.turns,2);assert.equal(quick.quick.replay.replies,2);
const sample=cli(['review',p.join(root,'test','sample-chat.txt'),'--card',card]);
assert.equal(sample.metrics.turns,3);assert(sample.hits.some(x=>x.label.includes('反转')));
const run=p.basename(sample.dir);
const r=cli(['report',run,'--card',card,'--compact']);
assert.equal(r.metrics.uncanny,2);assert.equal(r.id,run);
assert(cli(['brief',run,'--card',card]).issues.some(x=>x.label.includes('反转')));
assert.match(cli(['packet',run,'--card',card]),/剧情因果/);
const piped=cli(['review','--stdin','--compact','--card',card],{input:'玩家：我不去。\n角色：你点了点头。'});
assert.equal(piped.metrics.uncanny,1);
console.log('Packaged qm.cmd, script plan, real card check --replay, review, archive, UTF-8 stdin passed.');
if(process.argv.includes('--replay')){
  const audit=cli(['test','audit',card,'--replay',run]);
  console.log('Audit report:',audit.dir,audit.md.slice(0,100));
  assert.equal(audit.results.length,2);assert.match(audit.md,/回放 3 轮/);
  for(const v of audit.results) {
    console.log('View',v.width,v.height,'frames',v.frames.length,'errors',v.errors.length,'network failures',v.failed.length,'shell warnings',v.shellWarnings.length);
    assert(v.frames.some(f=>f.width===v.width&&f.height===v.height));
    assert(v.frames.some(f=>f.text?.includes('纸条')));assert.equal(v.errors.length,0);
    const file=p.join(audit.dir,v.screenshot);assert(fs.statSync(file).size>2500);
  }
}
console.log('Bundle verification passed');
