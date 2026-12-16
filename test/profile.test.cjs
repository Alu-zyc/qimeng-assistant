'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const p = require('node:path');
const os = require('node:os');
const {execFileSync} = require('node:child_process');

test('首次启动不继承其他版本的配置或自动扫描相邻卡片', t => {
  const tmp = fs.mkdtempSync(p.join(os.tmpdir(), 'qm-first-'));
  t.after(() => fs.rmSync(tmp, {recursive:true, force:true}));
  const other = p.join(tmp, 'QimengAssistant');
  const card = p.join(tmp, '写卡', 'demo');
  const source = p.join(tmp, '写卡', 'qimeng-assistant', 'src');
  for (const dir of [other, card, source]) fs.mkdirSync(dir, {recursive:true});
  fs.writeFileSync(p.join(card, 'card.json'), JSON.stringify({name:'demo'}));
  const legacy = p.join(other, 'settings.json');
  const old = JSON.stringify({roots:[card], scripts:{sample:['hello']}});
  fs.writeFileSync(legacy, old);
  fs.copyFileSync(p.resolve(__dirname, '../src/core.cjs'), p.join(source,'core.cjs'));
  const script = "const c=require('./core.cjs');console.log(JSON.stringify([c.home,c.settings(),c.scan().cards]))";
  function readProfile(dir) {
    const env={...process.env, LOCALAPPDATA:tmp, QM_DATA_DIR:dir};
    return JSON.parse(execFileSync(process.execPath, ['-e',script], {cwd:source,env,encoding:'utf8'}));
  }
  for (const dir of ['',p.join(tmp,'test-data')]) {
    const [home,settings,cards] = readProfile(dir);
    assert.equal(home,dir || p.join(tmp,'QimengAssistant-OSS'));
    assert.deepEqual(settings,{roots:[],bindings:{},folders:[],scripts:{}});
    assert.deepEqual(cards,[]);
  }
  assert.equal(fs.readFileSync(legacy,'utf8'),old);
});
