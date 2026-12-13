import test from 'node:test';
import assert from 'node:assert/strict';
import { parseAgy } from './parser.js';
import { watchAgy } from './monitor.js';

const start = '[00:00] run-agy 启动 cwd=D:\\secret resume=(新会话) idle=180s max=disabled skipPermissions=false';
const done = `${start}\n[00:02] tool ACTIVE: read_file\n================ AGY 运行汇总 ================\nconversation_id : abc\nstatus          : SUCCESS\nexit_reason     : OK\nagy_exit_code   : 0\nduration        : 2.03s（agy 自报 1.90s）\nusage           : total_tokens=10\n----------------------------------------------\nresponse:\nhello\n==============================================\n`;
const row = (id, extra = {}) => ({ id, owner: 's1', label: `node 'D:\\deepseek harness\\run-agy.mjs' --prompt secret`, status: 'running', startedAt: 100000, ...extra });
function harness(initial = []) {
  let snap = { rows: { s1: initial }, observed: {} }; const listeners = new Set(); const calls = []; const releases = [];
  const notify = () => { for (const fn of [...listeners]) fn(); };
  return { calls, releases, jobs: { state: { getSnapshot: () => snap, subscribe(fn) { listeners.add(fn); return () => listeners.delete(fn); } }, watchRows(id) { calls.push(['rows',id]); return () => releases.push(['rows',id]); }, observe(s,id) { calls.push(['observe',s,id]); return () => releases.push(['observe',id]); } }, set(rows, observed = {}) { snap = { rows: { s1: rows }, observed }; notify(); }, listeners };
}
test('严格筛选并发作业，资源按 id 释放，禁止误抓', () => {
 const h = harness([row('a'),row('b',{label:'node run-agy.mjs --prompt x'}),row('bad',{owner:'s2'}),row('unowned',{owner:undefined}),row('echo',{label:'echo node run-agy.mjs'}),row('other',{label:'node other.mjs run-agy.mjs'}),row('sub',{label:'node run-agy.mjs.evil'})]); let cards;
 const stop = watchAgy(h.jobs,'s1',x => cards=x,parseAgy);
 assert.deepEqual(cards.map(c=>c.id),['a','b']); assert.deepEqual(h.calls,[['rows','s1'],['observe','s1','a'],['observe','s1','b']]);
 assert(!JSON.stringify(cards).includes('secret')); h.set([row('b')]); assert.deepEqual(h.releases,[['observe','a']]);
 stop(); stop(); assert.deepEqual(h.releases,[['observe','a'],['observe','b'],['rows','s1']]); assert.equal(h.listeners.size,0);
});
test('分块、截断、状态竞态、错误脱敏与时间', () => {
 const h=harness([row('a')]); let cards; const stop=watchAgy(h.jobs,'s1',x=>cards=x,parseAgy);
 h.set([row('a')],{a:{text:start.slice(0,20),streaming:true}}); assert.equal(cards[0].conversationId,null);
 h.set([row('a')],{a:{text:`${start}\n[00:02] tool ACTIVE: read_file`,streaming:true}}); assert.equal(cards[0].lastAt,102000); assert.equal(cards[0].events[0].tool,'read_file');
 h.set([row('a',{status:'completed',finishedAt:103000})],{a:{text:done,streaming:true}}); assert.equal(cards[0].status,'success'); assert.equal(cards[0].lastAt,103000);
 h.set([row('a',{status:'completed',finishedAt:103000})],{a:{text:'truncated',gapBefore:true,streaming:false,error:'C:\\secret'}}); assert.equal(cards[0].status,'success'); assert.equal(cards[0].gap,true); assert.equal(cards[0].observationError,true); assert(!JSON.stringify(cards).includes('C:\\secret')); stop();
});
test('终态未完整输出不得伪造成功，stopping 优先并可重新订阅', () => {
 const h=harness([row('a',{status:'stopping'})]); let cards; let stop=watchAgy(h.jobs,'s1',x=>cards=x,parseAgy); assert.equal(cards[0].status,'stopping');
 h.set([row('a',{status:'completed',finishedAt:110000})],{a:{text:start,streaming:true}}); assert.equal(cards[0].status,'incomplete');
 h.set([row('a',{status:'completed',finishedAt:110000})],{a:{text:start,streaming:false}}); assert.equal(cards[0].status,'incomplete');
 h.set([row('a',{status:'killed',finishedAt:110000})],{a:{text:start,streaming:false}}); assert.equal(cards[0].status,'cancelled');
 stop(); stop=watchAgy(h.jobs,'s1',x=>cards=x,parseAgy); assert.equal(h.calls.filter(c=>c[0]==='observe').length,2); stop();
});
test('按启动时间倒序且稳定，不因旧任务完成抢顶，也不修改源数组', () => {
 const rows = Object.freeze([row('old',{startedAt:10}), row('invalid',{startedAt:NaN}), row('tie-a',{startedAt:30}), row('new',{startedAt:40}), row('tie-b',{startedAt:30}), row('missing',{startedAt:undefined})]);
 const h=harness(rows); let cards; const stop=watchAgy(h.jobs,'s1',x=>cards=x,parseAgy);
 const order=['new','tie-a','tie-b','old','invalid','missing'];
 assert.deepEqual(cards.map(x=>x.id),order); assert.deepEqual(rows.map(x=>x.id),['old','invalid','tie-a','new','tie-b','missing']);
 const settled = Object.freeze([row('old',{startedAt:10,status:'completed',finishedAt:1000}), ...rows.slice(1)]);
 h.set(settled,{old:{text:done,streaming:false}}); assert.deepEqual(cards.map(x=>x.id),['new','tie-a','tie-b','invalid','missing','old']); assert.equal(cards.find(x=>x.id==='old').status,'success');
 h.set([]); assert.deepEqual(cards,[]); stop();
});
test('运行和停止中优先，完成后按组内时间自动归位', () => {
 const rows=Object.freeze([row('done',{startedAt:90,status:'completed'}),row('older',{startedAt:10}),row('stopping',{startedAt:20,status:'stopping'}),row('newer-done',{startedAt:100,status:'failed'}),row('invalid-live',{startedAt:NaN}),row('invalid-end',{startedAt:undefined,status:'killed'})]);
 const h=harness(rows); let cards; const stop=watchAgy(h.jobs,'s1',x=>cards=x,parseAgy);
 assert.deepEqual(cards.map(c=>c.id),['stopping','older','invalid-live','newer-done','done','invalid-end']);
 assert.equal(cards.find(c=>c.id==='done').status,'incomplete');
 h.set([rows[0],row('older',{startedAt:10,status:'completed'}),...rows.slice(2)],{older:{text:start,streaming:true}});
 assert.equal(cards.find(c=>c.id==='older').status,'incomplete');
 assert.deepEqual(cards.map(c=>c.id),['stopping','invalid-live','newer-done','done','older','invalid-end']);
 stop();
});
test('无效 session 不订阅，防止无主越权观察', () => {
 for (const id of [undefined,null,'','  ',0]) { const h=harness([row('a',{owner:undefined})]); assert.throws(()=>watchAgy(h.jobs,id,()=>{},parseAgy),TypeError); assert.deepEqual(h.calls,[]); assert.equal(h.listeners.size,0); }
});
test('不相关快照不重复解析，出现缺口之后拒绝伪造头', () => {
 const h=harness([row('a')]); let cards; let count=0; const parse=x=>{count++; return parseAgy(x)}; const stop=watchAgy(h.jobs,'s1',x=>cards=x,parse);
 const view={text:start,streaming:true}; h.set([row('a')],{a:view}); assert.equal(count,1); h.set([row('a'),row('b',{owner:'s2'})],{a:view}); assert.equal(count,1);
 h.set([row('a')],{a:{text:done,gapBefore:true,streaming:true}}); assert.equal(count,1); assert.equal(cards[0].gap,true); assert.equal(cards[0].status,'running');
 h.set([row('a')],{a:{text:done,streaming:false}}); assert.equal(count,1); assert.equal(cards[0].status,'running'); stop();
});
test('无 view 截断和终态，失败和取消高于成功但超时保留', () => {
 const h=harness([row('a',{output:{earliest:10},status:'completed'})]); let cards; const stop=watchAgy(h.jobs,'s1',x=>cards=x,parseAgy); assert.equal(cards[0].gap,true); assert.equal(cards[0].status,'incomplete'); stop();
 const h2=harness([row('b')]); let result; const stop2=watchAgy(h2.jobs,'s1',x=>result=x,parseAgy);
 h2.set([row('b',{status:'failed'})],{b:{text:done,streaming:false}}); assert.equal(result[0].status,'failed');
 h2.set([row('b',{status:'killed'})],{b:{text:done,streaming:false}}); assert.equal(result[0].status,'cancelled');
 h2.set([row('b',{status:'failed'})],{b:{text:start,streaming:false}}); assert.equal(result[0].status,'failed');
 const timeout=done.replace('exit_reason     : OK','exit_reason     : IDLE_TIMEOUT'); h2.set([row('b',{status:'killed'})],{b:{text:timeout,streaming:false}}); assert.equal(result[0].status,'timeout'); stop2();
});
