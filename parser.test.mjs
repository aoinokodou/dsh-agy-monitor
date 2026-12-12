import test from 'node:test';
import assert from 'node:assert/strict';
import { parseAgy } from './parser.js';

const start = '[00:00] run-agy 启动 cwd=D:\\secret resume=(新会话) idle=180s max=disabled skipPermissions=false';
const summary = ({ status = 'SUCCESS', reason = 'OK', response = '正文', extra = '', usage = 'input_tokens=12 output_tokens=0 total_tokens=12', id = 'abc-123' } = {}) => `${start}\n[00:01] init conversation_id=abc-123\n[00:02] tool ACTIVE: private/path --prompt=secret\n\n================ AGY 运行汇总 ================\nconversation_id : ${id}\nstatus          : ${status}\nexit_reason     : ${reason}\nagy_exit_code   : 0\nduration        : 2.03s（agy 自报 1.90s）\nusage           : ${usage}\n${extra}----------------------------------------------\nresponse:\n${response}\n==============================================\n`;

test('严格启动识别，拒绝普通日志与伪标记', () => {
  assert.equal(parseAgy('ordinary run-agy 启动\n' + summary()), null);
  assert.equal(parseAgy('[00:00] run-agy 启动 cwd=x'), null);
  assert.equal(parseAgy(null), null);
});
test('运行中只保留安全事件，不暴露工具参数及原始输出', () => {
  const p = parseAgy(`${start}\n[00:01] init conversation_id=abc\n[00:02] stderr: D:\\private secret\n[00:03] raw: status=SUCCESS\n[00:04] tool ACTIVE: secret args`);
  assert.equal(p.status, 'running'); assert.equal(p.conversationId, 'abc');
  assert.deepEqual(p.events.map(x => x.label), ['会话已初始化', '工具运行中']);
  assert(!JSON.stringify(p).includes('secret'));
});
test('成功汇总及真实数值，正文标记不劫持元数据', () => {
  const body = '首行\nexit_reason     : INTERRUPTED\n================ AGY 运行汇总 ================\n末行';
  const p = parseAgy(summary({ response: body }));
  assert.equal(p.status, 'success'); assert.equal(p.response, body); assert.equal(p.duration, '2.03s');
  assert.deepEqual(p.usage, { input_tokens: 12, output_tokens: 0, thinking_tokens: null, cache_read_tokens: null, total_tokens: 12 });
  assert(!JSON.stringify(p.events).includes('private'));
});
test('汇总状态以 exit_reason 为准，错误不暴露', () => {
  for (const [reason, expected] of [['IDLE_TIMEOUT','timeout'], ['TOTAL_TIMEOUT','timeout'], ['PRINT_TIMEOUT','timeout'], ['INTERRUPTED','cancelled'], ['SPAWN_ERROR','failed'], ['AGY_ERROR','failed']]) {
    const p = parseAgy(summary({ status: '(未收到 result 事件)', reason, extra: 'error           : C:\\secret prompt\nstderr_tail     : secret\n', usage: '(无)', response: '(空)', id: '(未知)' }));
    assert.equal(p.status, expected); assert.equal(p.response, ''); assert.equal(p.conversationId, null);
    assert(!JSON.stringify(p).includes('secret')); assert.equal(p.usage.total_tokens, null);
  }
  assert.equal(parseAgy(summary({status:'FAILURE',reason:'OK'})).status, 'failed');
});
test('截断汇总不能伪造完成状态', () => {
  assert.equal(parseAgy(summary().replace(/==============================================\n$/, '')).status, 'running');
  assert.equal(parseAgy(`${start}\n[00:01] raw: ================ AGY 运行汇总 ================`).status, 'running');
});
test('事件数限制为最近 100 条', () => {
  const p = parseAgy(start + '\n' + Array.from({length: 150}, (_, i) => `[${String(i).padStart(2,'0')}:00] tool ACTIVE: secret`).join('\n'));
  assert.equal(p.events.length, 100); assert.equal(p.events[0].time, '50:00');
});
test('安全工具名、阶段与耗时可提取，路径和参数不泄漏', () => {
  const p = parseAgy(`${start}\n[00:01] tool ACTIVE: read_file\n[00:02] tool DONE: read_file (1.23s)\n[00:03] tool DONE: C:\\secret (2.00s)\n[00:04] tool ACTIVE: read_file --prompt=secret`);
  assert.deepEqual(p.events[0], { time: '00:01', label: '工具运行中', tool: 'read_file', phase: 'ACTIVE', duration: '' });
  assert.deepEqual(p.events[1], { time: '00:02', label: '工具状态更新', tool: 'read_file', phase: 'DONE', duration: '1.23s' });
  assert.deepEqual(p.events[2], { time: '00:03', label: '工具状态更新' });
  assert.deepEqual(p.events[3], { time: '00:04', label: '工具运行中' });
  assert(!JSON.stringify(p.events).includes('secret'));
});
test('不解析未知 usage 或无效会话 ID', () => {
  const p = parseAgy(summary({usage:'{"secret":"value"}', id:'D:\\private'}));
  assert.equal(p.conversationId, null); assert.equal(p.usage.input_tokens, null);
  assert(!JSON.stringify(p).includes('private'));
});
