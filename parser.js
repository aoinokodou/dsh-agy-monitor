// Parse only the wrapper's stdout, never stderr or command arguments.
const START = /^\[\d{2,}:\d{2}\] run-agy 启动 cwd=.+ resume=\S+ idle=\d+(?:\.\d+)?s max=(?:disabled|\d+(?:\.\d+)?s) skipPermissions=(?:true|false)$/;
const HEADER = '================ AGY 运行汇总 ================';
const DIVIDER = '----------------------------------------------';
const FOOTER = '==============================================';
const KEYS = ['input_tokens', 'output_tokens', 'thinking_tokens', 'cache_read_tokens', 'total_tokens'];
const ID = /^[A-Za-z0-9_-]{1,128}$/;
const REASONS = /^(OK|IDLE_TIMEOUT|TOTAL_TIMEOUT|PRINT_TIMEOUT|INTERRUPTED|SPAWN_ERROR|AGY_ERROR|AGY_[A-Z0-9_]+)$/;
const MAX_EVENTS = 100;

export function parseAgy(text) {
  if (typeof text !== 'string') return null;
  const lines = text.replace(/\r\n/g, '\n').split('\n');
  if (!START.test(lines[0])) return null;
  const value = { conversationId: null, events: [], status: 'running', duration: '', usage: Object.fromEntries(KEYS.map(k => [k, null])), response: '', error: '' };
  let summary = -1;
  for (let i = 1; i < lines.length; i++) {
    if (lines[i] === HEADER) { summary = i; break; }
    const m = /^\[(\d{2,}:\d{2})\] (.*)$/.exec(lines[i]);
    if (!m) continue;
    const [, time, msg] = m;
    let label = '';
    const init = /^init conversation_id=([A-Za-z0-9_-]{1,128})$/.exec(msg);
    if (init && init[1] !== 'null' && init[1] !== 'undefined') { value.conversationId = init[1]; label = '会话已初始化'; }
    else if (/^tool ACTIVE: /.test(msg)) label = '工具运行中';
    else if (/^tool [A-Z_]+: /.test(msg)) label = '工具状态更新';
    else if (/^agent_response 开始输出（碎片不逐字刷屏，每 15s 心跳一次）$/.test(msg)) label = '开始生成回复';
    else if (/^agent_response 输出中… 已 \d+ 字符$/.test(msg)) label = '正在生成回复';
    else if (/^agent_response DONE(?: \(\d+\.\d{2}s\))?$/.test(msg)) label = '回复生成完成';
    else if (/^result status=[A-Z_]+ duration=(?:\d+\.\d{2}s|\(未知\))$/.test(msg)) label = '已收到结果';
    else if (/^!! 空闲看门狗触发:/.test(msg)) label = '空闲看门狗触发';
    else if (/^!! 总时长硬兜底触发:/.test(msg)) label = '总时长限制触发';
    else if (/^收到 SIG(?:INT|TERM)，清理子进程树…$/.test(msg)) label = '收到中断信号';
    if (label) {
      const tool = /^tool ([A-Z_]{1,24}): ([\w.-]{1,90})(?: \((\d+(?:\.\d+)?s)\))?$/.exec(msg);
      const info = tool ? { tool: tool[2], phase: tool[1], duration: tool[3] || '' } : {};
      value.events.push({ time, label, ...info });
      if (value.events.length > MAX_EVENTS) value.events.shift();
    }
  }
  if (summary < 0) return value;
  // Parse the fixed ordered envelope only. Arbitrary raw lines and response text
  // cannot become metadata; an incomplete envelope remains running.
  const rest = lines.slice(summary + 1);
  const c = /^conversation_id : (.*)$/.exec(rest[0] || '');
  const s = /^status          : (.*)$/.exec(rest[1] || '');
  const e = /^exit_reason     : (.*)$/.exec(rest[2] || '');
  const x = /^agy_exit_code   : (?:-?\d+|\(未获取\))(?:  signal=\S+)?$/.exec(rest[3] || '');
  const d = /^duration        : (\d+\.\d{2}s)（agy 自报 (?:\d+\.\d{2}s|\(未知\))）$/.exec(rest[4] || '');
  const u = /^usage           : (.*)$/.exec(rest[5] || '');
  if (!c || !s || !e || !REASONS.test(e[1]) || !x || !d || !u) return value;
  let n = 6;
  if (/^finished_reason : /.test(rest[n] || '')) n++;
  const hasError = /^error           : /.test(rest[n] || '');
  if (hasError) n++;
  if (/^stderr_tail     : /.test(rest[n] || '')) n++;
  if (rest[n] !== DIVIDER || rest[n + 1] !== 'response:') return value;
  let last = rest.length - 1;
  if (rest[last] === '') last--;
  if (rest[last] !== FOOTER) return value;
  value.conversationId = ID.test(c[1]) && c[1] !== 'null' && c[1] !== 'undefined' ? c[1] : null;
  value.duration = d[1];
  for (const token of u[1].split(' ')) {
    const match = /^(input_tokens|output_tokens|thinking_tokens|cache_read_tokens|total_tokens)=(\d+)$/.exec(token);
    if (match && Number.isSafeInteger(Number(match[2]))) value.usage[match[1]] = Number(match[2]);
  }
  const reason = e[1];
  value.status = reason === 'OK' && s[1] === 'SUCCESS' ? 'success' : /^(?:IDLE_TIMEOUT|TOTAL_TIMEOUT|PRINT_TIMEOUT)$/.test(reason) ? 'timeout' : reason === 'INTERRUPTED' ? 'cancelled' : 'failed';
  // Error contents can include paths, prompts, or secrets: expose only a fixed category.
  if (hasError || value.status === 'failed' || value.status === 'timeout' || value.status === 'cancelled') value.error = ({ timeout: '运行超时', cancelled: '运行已中断', failed: '运行失败' })[value.status] || '运行报告错误';
  const body = rest.slice(n + 2, last).join('\n');
  value.response = body === '(空)' ? '' : body;
  return value;
}
