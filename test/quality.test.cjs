'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),p=require('node:path'),os=require('node:os');
const tmp=fs.mkdtempSync(p.join(os.tmpdir(),'qm-quality-'));
delete process.env.QM_DATA_DIR;
process.env.LOCALAPPDATA=tmp;
const c=require('../src/core.cjs'),kit=require('../src/shared.js');
const {turnsOf,analyze,clean,report,watchList}=require('../src/review.cjs');
const archive=require('../src/archives.cjs'),t=require('../src/testing.cjs');
const {perform}=require('../src/service.cjs');
const {main}=require('../src/cli.cjs');
const {inspect,links}=require('../src/inspect.cjs');
const {quick}=require('../src/quick.cjs');
test.after(()=>fs.rmSync(tmp,{force:true,recursive:true}));
function fixture() {
  const dir=c.mkdir(p.join(tmp,c.uid()));
  c.write(p.join(dir,'card.json'),{name:'来信',formatVersion:1,language:'zh-Hans',type:'story',media:{}});
  c.atomic(p.join(dir,'definition.md'),'邮差。');c.atomic(p.join(dir,'welcome.md'),'门下塞来一封信。');
  return c.card(dir);
}
const issue=(result,name)=>result.hits.find(h=>h.label===name);
test('文风与伪人感分开统计，保留位置、判断依据和可操作建议',()=>{
  const a=analyze('玩家：请坐。\n角色：这不是接受，而是试探。他的嘴角精准地上扬了0.5毫米。你的内心其实很想答应。');
  assert.deepEqual([a.metrics.turns,a.metrics.style,a.metrics.uncanny],[1,1,1]);
  for (const name of ['对照句式','机械式精确描写','断言玩家内心']) {
    const h=issue(a,name);assert.ok(h,name);
    assert.match(h.id,/^[a-f0-9]{16}$/);assert.ok(h.reason&&h.fix);
    assert.equal(a.rows[0].body.slice(h.start,h.start+h.match.length),h.match);
  }
});
test('拒绝后被代写更优先，合并同一位置的两条线索',()=>{
  const a=analyze('玩家：我不同意，没接东西。\n角色：你不由自主地点了点头。他喉结滚了滚。');
  assert.equal(a.groups[0].label,'疑似反转玩家意愿');
  assert.equal(a.hits.filter(h=>h.type==='伪人感').length,1);
  assert.equal(issue(a,'替玩家决定'),undefined);
});
test('不把否定和询问推断成替玩家接受',()=>{
  for (const answer of ['你没有点头。','你没同意，他就把纸收了起来。','“你答应了吗？”他问。','你不必答应。']) {
    const a=analyze([{user:'我不去。',answer}]);assert.equal(a.metrics.uncanny,0,answer);
  }
});
test('重复动作和原句能指回相关轮次，短句问答不过早贴标签',()=>{
  const a=analyze(Array.from({length:3},()=>({answer:'他停了一秒。远处的火车又一次驶过木桥。你看见了吗？'})));
  assert.deepEqual(issue(a,'动作跨轮复用').related,[1,2]);
  assert.deepEqual(issue(a,'跨轮重复原句').related,[1]);
  assert.equal(issue(a,'连续问句收尾倾向').n,3);
  assert.equal(analyze([{answer:'你去哪？'},{answer:'什么时候走？'}]).metrics.stall,0);
});
test('普通动作、真实场景数字和合理请求不判机械反应',()=>{
  const a=analyze('玩家：我不去。\n角色：他转身拿起尺子，量了门缝，只有三毫米。“我不能继续走了。”');
  assert.equal(a.hits.length,0);
});
test('忽略状态、选项、代码、HTML 注释和未闭合块，单列协议问题',()=>{
  const raw='第一行。\n<!--喉结滚了滚--><style>指节发白</style>[status]他停了一秒[/status]\n```js\n你点了点头\n```\n[记忆]你不由自主地点了点头。';
  const data=analyze([{user:'他停了一秒。',answer:raw}]);
  assert.equal(data.metrics.style,0);assert.equal(data.metrics.uncanny,0);
  assert.equal(data.metrics.protocol,1);assert.equal(clean(raw),'第一行。');
  const out=report(p.join(tmp,'report'),[{answer:'开门。<think>这部分不应包含在复核包中</think>'}]);
  assert.doesNotMatch(c.read(p.join(out.dir,'AI复核.txt')),/这部分不应包含/);assert.ok(out.hits.some(x=>x.type==='协议'));
});
test('作者关注词按字面量匹配，限定数量和长度',()=>{
  const r=analyze('角色：指令 a.*b 不能当作正则。',{words:'a.*b，a.*b，zzz'});
  assert.equal(r.hits[0].match,'a.*b');assert.equal(r.hits.length,1);
  assert.throws(()=>watchList(['长'.repeat(49)]),/关注词/);
});
test('JSONL、官方事件、连续玩家消息、Markdown 和单段正文',async()=>{
  const rows=turnsOf('{"role":"user","content":"等一下"}\n{"role":"user","content":"等等"}\n{"role":"assistant","content":[{"text":"怎么了？"}]}');
  assert.equal(rows[0].user,'等一下\n等等');assert.equal(rows[0].answer,'怎么了？');
  assert.equal(turnsOf({result:{answer:'你好',finishReason:'stop'}})[0].finish,'stop');
  assert.equal(turnsOf('## 1\n第一段\n## 2\n第二段').length,2);
  const a=await perform('review',{text:'空气仿佛凝固了。',single:true,title:'片段',compact:true});
  assert.equal(a.metrics.style,1);assert.equal(a.meta.title,'片段');assert.equal(a.rows,undefined);
  await assert.rejects(perform('review',{single:true,text:'  '}),/正文/);
});
test('归档后可标记、撤销、重新加载，原始记录不变，模型目录不可串读',async()=>{
  const card=fixture(),out=archive.importLog(card,'角色：这不是告别，而是开始。');
  const id=p.basename(out.dir),hit=out.hits[0].id;
  const raw=c.read(p.join(out.dir,'turns.json'));
  archive.mark(card,{id,hit,value:'keep'});assert.equal(archive.readReport(card,id).marks[hit],'keep');
  archive.mark(card,{id,hit,value:''});assert.deepEqual(archive.readReport(card,id).marks,{});
  assert.equal(c.read(p.join(out.dir,'turns.json')),raw);
  assert.throws(()=>archive.mark(card,{id,hit:'bad',value:'keep'}));
  assert.throws(()=>archive.reportDir(card,id,'..'));
  assert.throws(()=>archive.reportDir(card,'../'+id));
  assert.throws(()=>archive.reportDir(fixture(),id));assert.equal(archive.reports(card).length,1);
});
test('兼容旧报告的原文定位、路径变动和作者标记',()=>{
  const c1=fixture(),dir=archive.newRun(c1),id=p.basename(dir);
  c.write(p.join(dir,'report.json'),{meta:{title:'旧卡',source:'导入记录'},metrics:{turns:1},rows:[{n:1,summary:'摘录'}],hits:[{n:1,type:'八股',label:'惯用动作',quote:'指节发白'}],dir:'以前的路径'});
  c.write(p.join(dir,'turns.json'),[{answer:'他指节发白。'}]);
  const r=archive.readReport(c1,id);assert.equal(r.dir,dir);assert.equal(r.rows[0].body,'他指节发白。');
  assert.ok(r.hits[0].fix);assert.equal(archive.reports(c1)[0].title,'旧卡');
});
const librarySample=[
  {id:'01',fileName:'图集/幕[一].png',kind:'image',imageUrl:'https://img.invalid/a(1).png?q=a&v=b'},
  {id:'02',fileName:'转场.mp3',kind:'audio',imageUrl:'https://img.invalid/b.mp3'},
  {id:'03',fileName:'雨巷.png',kind:'image',imageUrl:'https://img.invalid/c.png'}
];
test('图床保留选择顺序、去重、排除错误和非 HTTPS 记录',()=>{
  const a=kit.library({imageList:[librarySample[2],librarySample[0],librarySample[2],{url:'http://invalid/'},{url:'https://bad.invalid/',error:'失败'},{url:'https://u:x@bad.invalid/'}]});
  assert.equal(a.items.length,2);assert.equal(a.skipped,4);
  assert.equal(kit.formatLinks(a.items),'https://img.invalid/c.png\r\nhttps://img.invalid/a(1).png?q=a&v=b');
  assert.throws(()=>kit.formatLinks([]),/有效/);assert.throws(()=>kit.library({result:'error'}),/素材列表/);
  assert.deepEqual(kit.library({total:0,imageList:null}).items,[]);
});
test('Markdown、HTML 和 JSON 格式正确处理图名、括号、非图片与特殊字符',()=>{
  const md=kit.formatLinks(librarySample,'markdown');
  assert.ok(md.startsWith('![幕\\[一\\]](https://img.invalid/a%281%29.png?q=a&v=b)'));
  assert.ok(md.includes('\r\n[转场]('));
  const html=kit.formatLinks([...librarySample,{name:'"<x>.png',url:'https://img.invalid/z.png'}],'html');
  assert.match(html,/q=a&amp;v=b/);assert.match(html,/&quot;&lt;x&gt;/);assert.match(html,/<a href=/);
  const arr=JSON.parse(kit.formatLinks(librarySample,'json'));assert.equal(arr[0].name,'图集/幕[一].png');
});
test('AI 按 ID 输出当前页链接，未找到时不交付半批结果',async()=>{
  const fake=async args=>{assert.equal(args[0],'media');assert.equal(args[1],'ls');return {imageList:librarySample,total:3}};
  const r=await links({ids:'03,01',format:'json'},fake);
  assert.deepEqual(r.urls,[librarySample[2].imageUrl,librarySample[0].imageUrl]);
  await assert.rejects(links({ids:'03,x'},fake),/当前页/);
  await assert.rejects(links({page:-1},fake),/页码/);
});

test('剧本导入支持行文本和多行 JSON，拒绝空轮、异常长度和过多轮次',()=>{
  assert.deepEqual(kit.parseScript('玩家：一\n\n玩家：二'),['一','二']);
  assert.deepEqual(kit.parseScript('["第一行\\n第二行"]'),['第一行\n第二行']);
  assert.throws(()=>kit.parseScript('[""]'));assert.throws(()=>kit.parseScript('a\n'.repeat(21)));
  assert.throws(()=>kit.parseScript('["坏 JSON"'));
  assert.throws(()=>kit.parseScript(JSON.stringify([1])));
  for (const [k,value] of Object.entries(kit.templates)) if(k!=='空白剧本')assert.deepEqual(kit.parseScript(JSON.stringify(value)),value);
});
test('固定价、动态上界和余额下限影响预算估算，未知价格不自动填入',()=>{
  const models=t.models([{group:'默认',families:[{family:'a',variants:[{value:'A',billingType:'fixed',costScore:5},{value:'B',billingType:'dynamic',estMinScore:2,estMaxScore:8}]}]}]);
  assert.equal(models[1].group,'默认');
  const a=kit.estimate(models,4,{budget:'64',reserve:'8',floor:10},44);
  assert.deepEqual([a.requests,a.peak,a.amount,a.provision,a.capacity],[8,8,52,64,4]);
  assert.equal(kit.estimate([{}],4,{},null).peak,null);
  assert.equal(t.balance({available:0}),0);
  assert.equal(t.balance({available:'bad'}),null);
});
test('CLI 提供可复用模板与离线预算试算，非法开场不发请求',async()=>{
  assert((await main(['test','templates'])).templates['拒绝与边界']);
  const result=await main(['test','plan','--script','示例剧本.json','--budget','40','--reserve','10','--model','A,B']);
  assert.equal(result.requests,8);assert.equal(result.capacityByReserve,4);
  assert.throws(()=>t.plan({models:['X'],script:['走'],budget:20,reserve:10,opening:-1}),/开场/);
});
test('Hearthroom 体检即使有错误也保留原始位置和分类',async()=>{
  const r=await inspect(fixture(),async (args,time,options)=>{
    if(args[1]==='check') {assert(options.keepFindings);return {checkFailed:true,findings:[{level:'error',where:'rules.json',msg:'invalid pattern'}]}}
    return {local:['definition.md: definition is empty'],changedSections:['welcome']};
  });
  assert.equal(r.ok,false);assert.deepEqual(r.counts,{error:1,warning:1,info:0});assert.match(r.findings[0].title,/正则/);
  assert.equal(r.findings[1].where,'definition.md');assert.equal(r.raw.check.findings[0].msg,'invalid pattern');
});
test('本地快测只运行 check 和 status，优先预览回复，保留 CLI 协议统计',async()=>{
  const card=fixture(),seen=[];
  c.atomic(p.join(card.dir,'preview','replies.md'),'## 第一段\n他停了一秒。\n## 第二段\n你心里其实很清楚。');
  const r=await quick(card,{},async args=>{
    seen.push(args);return args[1]==='status'?{}:{findings:[],replay:{replies:2,withBlock:1,overhead:0.27,overThreshold:true}};
  });
  assert.deepEqual(seen.map(x=>x[1]),['check','status']);assert.ok(seen[0].includes('--replay'));
  assert.equal(r.metrics.turns,2);assert.equal(r.metrics.style,1);assert.equal(r.metrics.uncanny,1);
  assert.match(r.quick.protocol,/27%/);assert.equal(archive.reports(card)[0].source,'本地快测');
});
test('CLI 不可用时仍可评测主开场，只有模板注释时不伪造轮次',async()=>{
  const card=fixture();const deny=async()=>{throw Error('CLI 未安装')};
  const a=await quick(card,{},deny);assert.equal(a.ok,false);assert.equal(a.metrics.turns,1);
  c.atomic(p.join(card.dir,'welcome.md'),'<!-- Opening message -->');
  const b=await quick(card,{},deny);assert.equal(b.metrics.turns,0);assert.match(b.quick.note,/仅运行文件/);
});
const opts={models:['A','B'],script:['我不去。','我等着。'],budget:40,reserve:10,trial:true,spend:true,yes:true};
function trialFixture() {
  const calls=[];
  const call=async args=>{
    calls.push(args);
    if(args[0]==='wallet')return {available:120};
    if(args[0]==='models')return [{value:'A',costScore:10},{value:'B',costScore:10}];
    if(args[0]==='play')return {result:{answer:'他停了一秒。',operationStatus:{settled:true,chargeCredits:10}}};
    if(args[1]==='push'&&args.includes('--validate'))c.write(p.join(args[2],'.hearthroom/state.json'),{roleId:'42',target:'trial'});
    return {};
  };
  return {call,calls};
}
test('多模型对照回溯单模型详情、同轮共现与逐轮进度',async()=>{
  const card=fixture(),fake=trialFixture(),progress=[];
  const r=await t.play(card,opts,fake.call,line=>progress.push(line));
  assert.equal(r.metrics.turns,4);assert.equal(r.metrics.style,4);assert.equal(r.cost,40);
  assert.deepEqual(r.shared[0].rounds,[1,2]);assert.equal(progress.at(-1).done,4);
  const id=p.basename(r.dir),a=archive.readReport(card,id,2);assert.equal(a.meta.model,'B');
  assert.equal(archive.brief(card,id,2).id,id);assert.equal(a.rows.length,2);
  assert.equal((await perform('packet',{card:card.dir,id,modelIndex:2})).includes('他停了一秒'),true);
});
test('请求停止后不再发送，仍保留已结算轮次和进度',async()=>{
  const card=fixture(),fake=trialFixture();
  const r=await t.play(card,opts,fake.call,()=>{},()=>fake.calls.some(x=>x[0]==='play'));
  assert.equal(r.stop,'用户停止');assert.equal(r.cost,10);assert.equal(r.summary[0].complete,false);
  assert.equal(fake.calls.filter(x=>x[0]==='play').length,1);
});
test('私有试验绑定在中途变化时停止后续发送',async()=>{
  const fake=trialFixture();
  const result=await t.play(fixture(),opts,async args=>{
    const reply=await fake.call(args);
    if(args[0]==='play')c.write(p.join(args[1],'.hearthroom/state.json'),{target:'owned',roleId:'99'});
    return reply;
  });
  assert.match(result.stop,/绑定/);assert.equal(result.cost,10);
});
test('CLI 的 ID 类型为数字时仍拒绝误用正式卡号',async()=>{
  const card=fixture(),fake=trialFixture();card.id='42';
  await assert.rejects(t.play(card,opts,async args=>{
    const reply=await fake.call(args);
    if(args.includes('--validate'))c.write(p.join(args[2],'.hearthroom/state.json'),{target:'trial',roleId:42});
    return reply;
  }),/独立/);
  assert(!fake.calls.some(x=>x[0]==='play'));
});
test('发出消息后网络异常只记录待核账，不再自动发送',async()=>{
  const card=fixture(),fake=trialFixture();
  const r=await t.play(card,opts,async args=>{const data=await fake.call(args);if(args[0]==='play')throw Error('连接中断');return data});
  assert.equal(r.uncertain,true);assert.equal(r.metrics.turns,0);assert.equal(r.log.length,1);assert.equal(r.cost,0);
  assert.equal(archive.reports(card)[0].uncertain,true);
});

test('导入 Windows 中文记录识别 GBK、UTF-8 BOM 和 UTF-16 LE',()=>{
  assert.equal(kit.decodeText(Buffer.from([0xd6,0xd0,0xce,0xc4])),'中文');
  assert.equal(kit.decodeText(Buffer.from('\uFEFF中文','utf8')),'中文');
  assert.equal(kit.decodeText(Buffer.from('\uFEFF中文','utf16le')),'中文');
});

test('改稿清单与作者标记同步，忽略证据不会混入 AI 摘录',async()=>{
  const card=fixture(),r=archive.importLog(card,'角色：他停了一秒。你点了点头。');
  const id=p.basename(r.dir),args=['brief',id,'--card',card.dir];
  assert.equal((await main(args)).count,2);
  archive.mark(card,{id,hit:r.hits[0].id,value:'skip'});
  archive.mark(card,{id,hit:r.hits[1].id,value:'keep'});
  const brief=await main(args);assert.equal(brief.selectedByAuthor,true);assert.equal(brief.count,1);
  assert.equal(brief.issues[0].label,'替玩家决定');
  archive.mark(card,{id,hit:r.hits[1].id,value:'skip'});assert.equal((await main(args)).count,0);
});
test('可导入多条事件加缩进结果的 Hearthroom play 输出',()=>{
  const data=turnsOf('{"event":"answer"}\n{\n"result":{"answer":"雨里有只猫。"}\n}');
  assert.equal(data.length,1);assert.equal(data[0].answer,'雨里有只猫。');
});
test('不把异常布尔账单当作零扣费，也不继续下一轮',async()=>{
  const fake=trialFixture();
  const r=await t.play(fixture(),opts,async args=>{
    const raw=await fake.call(args);if(args[0]==='play')raw.result.operationStatus.chargeCredits=false;
    return raw;
  });
  assert.equal(r.uncertain,true);assert.equal(r.log.length,1);assert.equal(t.balance({balance:true}),null);
});
