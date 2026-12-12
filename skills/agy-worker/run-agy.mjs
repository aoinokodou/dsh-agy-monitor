#!/usr/bin/env node
/**
 * run-agy.mjs — AGY CLI 流式包装器 + 空闲看门狗
 *
 * 纯 Node.js ESM，零外部依赖（只用 node: 内置模块）。
 * 作用：以字面参数数组拉起 `agy --output-format stream-json`，边跑边打印精简进度，
 *       用「空闲看门狗」识别真卡死（长时间无任何 stdout/stderr 数据）并强杀进程树，
 *       最后输出干净的汇总区块（conversation_id / status / exit_reason / duration / usage / response）。
 *
 * 用法：
 *   node run-agy.mjs --prompt "任务说明"
 *   node run-agy.mjs --prompt-file ./task.txt --cwd "D:\repo" --add-dir "D:\other"
 *   node run-agy.mjs --prompt "追加说明" --resume <conversation_id>
 *
 * 参数：
 *   --prompt <text>          提示词正文（与 --prompt-file 二选一，必填）
 *   --prompt-file <path>     从 UTF-8 文件读取提示词（避免长提示词 shell 转义问题）
 *   --resume <id>            续聊指定 conversation_id（透传 agy --resume）
 *   --cwd <dir>              子进程工作目录，默认当前目录
 *   --add-dir <dir>          额外授权目录，可重复（透传 agy --add-dir）
 *   --model <name>           模型（透传 agy --model）
 *   --effort <level>         推理档位 low|medium|high|xhigh|max（透传 agy --effort）
 *   --idle-timeout <sec>     空闲看门狗阈值，默认 180；连续无任何输出达阈值即判卡死
 *   --max-timeout <sec>      可选总时长硬上限；默认不设，同时透传 agy --print-timeout <sec>s
 *   --skip-permissions       显式追加 --dangerously-skip-permissions（默认不加）
 *   -h, --help               显示帮助
 *
 * 退出码：
 *   0  agy 退出码为 0 且 result.status === 'SUCCESS'
 *   3  总超时（agy print_timeout / 本脚本 max-timeout 硬兜底）
 *   4  空闲看门狗超时（IDLE_TIMEOUT），已强杀进程树
 *   1  其他错误（agy 非 0 退出、result 非 SUCCESS、无法启动 agy 等）
 *   2  参数用法错误
 *   130 被 SIGINT/SIGTERM 中断
 *
 * 测试钩子（仅用于本地 mock 验证，正常使用无需设置）：
 *   AGY_BIN       覆盖可执行文件名/路径，默认 'agy'
 *   AGY_BIN_ARGS  附加前置参数，JSON 数组字符串，例如 '["C:\\tmp\\mock-agy.mjs"]'
 */

import { spawn, spawnSync } from 'node:child_process';
import { readFileSync, statSync } from 'node:fs';
import { resolve } from 'node:path';
import process from 'node:process';

const EXIT_OK = 0;
const EXIT_FAIL = 1;
const EXIT_USAGE = 2;
const EXIT_TOTAL_TIMEOUT = 3;
const EXIT_IDLE_TIMEOUT = 4;
const EXIT_INTERRUPTED = 130;

const HEARTBEAT_MS = 15_000; // agent_response 文本碎片心跳间隔
const TOTAL_GRACE_MS = 3_000; // 本脚本硬兜底相对 agy print-timeout 的宽限
const KILL_FORCE_MS = 8_000; // 强杀后等待子进程退出的兜底时长
const TASKKILL_TIMEOUT_MS = 5_000; // taskkill 自身超时，避免清理动作把脚本挂死
const EXIT_GRACE_MS = 2_000; // child 'exit' 后等待 'close' 的宽限（孙进程占住 stdio 时兜底收尾）

const AGY_BIN = process.env.AGY_BIN || 'agy';
const AGY_BIN_ARGS = (() => {
  const raw = process.env.AGY_BIN_ARGS;
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.map(String) : [];
  } catch {
    return [];
  }
})();

const START = Date.now();

/* ------------------------------------------------------------------ */
/* 输出工具                                                            */
/* ------------------------------------------------------------------ */

function stamp() {
  const total = Math.floor((Date.now() - START) / 1000);
  const mm = String(Math.floor(total / 60)).padStart(2, '0');
  const ss = String(total % 60).padStart(2, '0');
  return `[${mm}:${ss}]`;
}

/** 带时间戳的进度行 */
function log(msg) {
  process.stdout.write(`${stamp()} ${msg}\n`);
}

/** 不带时间戳的原始行（汇总区块用） */
function out(msg) {
  process.stdout.write(`${msg}\n`);
}

function truncate(value, max) {
  const s = String(value ?? '').replace(/\s+/g, ' ').trim();
  return s.length > max ? `${s.slice(0, max)}…` : s;
}

function fmtSeconds(value) {
  return typeof value === 'number' && Number.isFinite(value) ? `${value.toFixed(2)}s` : '(未知)';
}

function fmtUsage(usage) {
  if (!usage || typeof usage !== 'object') return '(无)';
  const keys = ['input_tokens', 'output_tokens', 'thinking_tokens', 'cache_read_tokens', 'total_tokens'];
  const parts = keys.filter((k) => usage[k] != null).map((k) => `${k}=${usage[k]}`);
  return parts.length ? parts.join(' ') : JSON.stringify(usage);
}

/* ------------------------------------------------------------------ */
/* 参数解析                                                            */
/* ------------------------------------------------------------------ */

const HELP = `run-agy.mjs — AGY 流式包装器 + 空闲看门狗

用法:
  node run-agy.mjs --prompt "<任务说明>" [选项]
  node run-agy.mjs --prompt-file <path> [选项]

必填（二选一）:
  --prompt <text>        提示词正文
  --prompt-file <path>   从 UTF-8 文件读取提示词

可选:
  --resume <id>          续聊指定 conversation_id
  --cwd <dir>            工作目录（默认当前目录）
  --add-dir <dir>        额外授权目录，可重复
  --model <name>         模型
  --effort <level>       推理档位 low|medium|high|xhigh|max
  --idle-timeout <sec>   空闲看门狗阈值（默认 180）
  --max-timeout <sec>    可选总时长上限（默认不设，同时作为 agy --print-timeout）
  --skip-permissions     显式追加 --dangerously-skip-permissions（默认不加）
  -h, --help             显示本帮助

退出码: 0 成功 / 3 总超时 / 4 空闲看门狗超时 / 1 其他错误 / 2 用法错误 / 130 被中断`;

function usageError(message) {
  process.stderr.write(`run-agy: ${message}\n\n${HELP}\n`);
  process.exit(EXIT_USAGE);
}

function parseArgs(argv) {
  const opts = {
    prompt: null,
    promptFile: null,
    resume: null,
    cwd: process.cwd(),
    addDirs: [],
    model: null,
    effort: null,
    idleTimeout: 180,
    maxTimeout: null,
    skipPermissions: false,
  };

  // allowFlagLike: 允许取值本身以 '-' 开头（提示词正文可能以 -- 开头，不能误杀）
  const takeValue = (name, inline, index, allowFlagLike = false) => {
    if (inline !== undefined) return inline;
    const next = argv[index + 1];
    if (next === undefined) usageError(`参数 ${name} 缺少取值`);
    if (!allowFlagLike && next.startsWith('--')) usageError(`参数 ${name} 缺少取值`);
    return next;
  };

  for (let i = 0; i < argv.length; i += 1) {
    const raw = argv[i];
    if (!raw.startsWith('-')) usageError(`无法识别的多余参数: ${raw}`);

    const eq = raw.indexOf('=');
    const name = eq === -1 ? raw : raw.slice(0, eq);
    const inline = eq === -1 ? undefined : raw.slice(eq + 1);

    switch (name) {
      case '-h':
      case '--help':
        process.stdout.write(`${HELP}\n`);
        process.exit(EXIT_OK);
        break;
      case '--prompt':
        // 提示词正文允许以 '-' 开头（例如 "-- 请总结"），只要存在下一个 argv 元素就接受
        opts.prompt = takeValue(name, inline, i, true);
        if (inline === undefined) i += 1;
        break;
      case '--prompt-file':
        opts.promptFile = takeValue(name, inline, i);
        if (inline === undefined) i += 1;
        break;
      case '--resume':
        opts.resume = takeValue(name, inline, i);
        if (inline === undefined) i += 1;
        break;
      case '--cwd':
        opts.cwd = takeValue(name, inline, i);
        if (inline === undefined) i += 1;
        break;
      case '--add-dir':
        opts.addDirs.push(takeValue(name, inline, i));
        if (inline === undefined) i += 1;
        break;
      case '--model':
        opts.model = takeValue(name, inline, i);
        if (inline === undefined) i += 1;
        break;
      case '--effort':
        opts.effort = takeValue(name, inline, i);
        if (inline === undefined) i += 1;
        break;
      case '--idle-timeout':
        opts.idleTimeout = Number(takeValue(name, inline, i));
        if (inline === undefined) i += 1;
        break;
      case '--max-timeout':
        opts.maxTimeout = Number(takeValue(name, inline, i));
        if (inline === undefined) i += 1;
        break;
      case '--skip-permissions':
        opts.skipPermissions = true;
        break;
      default:
        usageError(`未知参数: ${name}`);
    }
  }

  if (opts.prompt !== null && opts.promptFile !== null) {
    usageError('--prompt 与 --prompt-file 只能二选一');
  }
  if (opts.prompt === null && opts.promptFile === null) {
    usageError('必须提供 --prompt 或 --prompt-file');
  }
  if (!Number.isFinite(opts.idleTimeout) || opts.idleTimeout <= 0) {
    usageError('--idle-timeout 必须是大于 0 的秒数');
  }
  if (opts.maxTimeout !== null && (!Number.isFinite(opts.maxTimeout) || opts.maxTimeout <= 0)) {
    usageError('--max-timeout 必须是大于 0 的秒数');
  }
  return opts;
}

/* ------------------------------------------------------------------ */
/* 主流程                                                              */
/* ------------------------------------------------------------------ */

const opts = parseArgs(process.argv.slice(2));

let prompt;
if (opts.promptFile !== null) {
  try {
    prompt = readFileSync(resolve(opts.promptFile), 'utf8');
  } catch (err) {
    usageError(`无法读取 --prompt-file: ${err.message}`);
  }
} else {
  prompt = opts.prompt;
}
if (!prompt || !prompt.trim()) usageError('提示词为空');

const workdir = resolve(opts.cwd);

// 前置校验工作目录：避免 Windows 下 spawn ENOENT 被误报成「无法启动 AGY」
try {
  const st = statSync(workdir);
  if (!st.isDirectory()) usageError(`工作目录不是目录: ${workdir}`);
} catch (err) {
  if (err && err.code === 'ENOENT') usageError(`工作目录不存在: ${workdir}`);
  usageError(`无法访问工作目录 ${workdir}: ${err.message}`);
}

const agyArgs = [
  '--print',
  prompt,
  '--output-format',
  'stream-json',
  ...(opts.maxTimeout === null ? [] : ['--print-timeout', `${opts.maxTimeout}s`]),
];
if (opts.resume) agyArgs.push('--resume', opts.resume);
for (const dir of opts.addDirs) agyArgs.push('--add-dir', dir);
if (opts.model) agyArgs.push('--model', opts.model);
if (opts.effort) agyArgs.push('--effort', opts.effort);
if (opts.skipPermissions) agyArgs.push('--dangerously-skip-permissions');

/* ---------------------------- 运行状态 ---------------------------- */

let conversationId = null;
let result = null;
let lastProgress = '(尚未收到任何进度)';
let responseChars = 0;
let firstResponsePrinted = false;
let lastHeartbeatAt = 0;
let killedBy = null; // 'idle' | 'total' | 'spawn' | 'signal'
let agyExitCode = null;
let agySignal = null;
let finalized = false;
let stdoutBuf = '';
let stderrBuf = '';
const stderrTail = [];

const idleMs = opts.idleTimeout * 1000;
const totalMs = opts.maxTimeout === null ? null : opts.maxTimeout * 1000;
let lastActivityAt = Date.now();

function touch() {
  lastActivityAt = Date.now();
}

/* ---------------------------- NDJSON 解析 ---------------------------- */

function handleStep(su) {
  if (su.conversation_id) conversationId = su.conversation_id;
  const stepType = su.step_type;
  const state = su.state;

  if (stepType === 'tool') {
    const name = su.tool_name || su.tool_info?.name || 'unknown';
    if (state === 'ACTIVE') {
      lastProgress = `tool ACTIVE: ${name}`;
      log(`tool ACTIVE: ${name}`);
    } else {
      const dur = su.duration_seconds != null ? ` (${fmtSeconds(su.duration_seconds)})` : '';
      lastProgress = `tool ${state}: ${name}${dur}`;
      log(`tool ${state}: ${name}${dur}`);
    }
    return;
  }

  if (stepType === 'agent_response') {
    const delta = typeof su.text_delta === 'string' ? su.text_delta : '';
    responseChars += delta.length;
    if (state === 'DONE') {
      const dur = su.duration_seconds != null ? ` (${fmtSeconds(su.duration_seconds)})` : '';
      lastProgress = `agent_response DONE${dur}`;
      log(`agent_response DONE${dur}`);
      return;
    }
    const now = Date.now();
    if (!firstResponsePrinted) {
      firstResponsePrinted = true;
      lastHeartbeatAt = now;
      lastProgress = 'agent_response 开始输出';
      log(`agent_response 开始输出（碎片不逐字刷屏，每 ${HEARTBEAT_MS / 1000}s 心跳一次）`);
    } else if (now - lastHeartbeatAt >= HEARTBEAT_MS) {
      lastHeartbeatAt = now;
      lastProgress = `agent_response 输出中（已 ${responseChars} 字符）`;
      log(`agent_response 输出中… 已 ${responseChars} 字符`);
    }
    return;
  }

  if (stepType === 'user_input') return; // 无信息量，不刷屏

  lastProgress = `step ${stepType} ${state}`;
  log(`step ${stepType} ${state}`);
}

function handleLine(line) {
  let ev;
  try {
    ev = JSON.parse(line);
  } catch {
    lastProgress = `非 JSON 输出: ${truncate(line, 160)}`;
    log(`raw: ${truncate(line, 200)}`);
    return;
  }

  const type = ev.event;
  if (type === 'init') {
    conversationId = ev.conversation_id || ev.init?.conversation_id || conversationId;
    lastProgress = `init conversation_id=${conversationId}`;
    log(`init conversation_id=${conversationId}`);
    return;
  }
  if (type === 'step_update') {
    handleStep(ev.step_update || {});
    return;
  }
  if (type === 'result') {
    result = ev.result || {};
    if (result.conversation_id) conversationId = result.conversation_id;
    lastProgress = `result status=${result.status}`;
    log(`result status=${result.status} duration=${fmtSeconds(result.duration_seconds)}`);
    return;
  }
  log(`event ${type ?? '(unknown)'}`);
}

/* ---------------------------- 进程树清理 ---------------------------- */

function killTree(pid) {
  if (!pid) return;
  if (process.platform === 'win32') {
    const r = spawnSync('taskkill', ['/PID', String(pid), '/T', '/F'], {
      stdio: 'ignore',
      windowsHide: true,
      timeout: TASKKILL_TIMEOUT_MS,
    });
    if (r.error) {
      log(`!! taskkill 调用失败: ${r.error.message}`);
    } else if (r.status !== 0) {
      // 进程可能已自行退出，属正常情况；仅提示，不改变退出码判定
      log(`!! taskkill 返回非 0（status=${r.status}），目标进程可能已退出，继续收尾`);
    }
  } else {
    try {
      process.kill(-pid, 'SIGKILL');
    } catch {
      try {
        process.kill(pid, 'SIGKILL');
      } catch {
        /* 进程可能已退出 */
      }
    }
  }
}

/* ---------------------------- 启动子进程 ---------------------------- */

log(
  `run-agy 启动 cwd=${workdir} resume=${opts.resume ?? '(新会话)'} ` +
    `idle=${opts.idleTimeout}s max=${opts.maxTimeout === null ? 'disabled' : `${opts.maxTimeout}s`} skipPermissions=${opts.skipPermissions}`,
);

const child = spawn(AGY_BIN, [...AGY_BIN_ARGS, ...agyArgs], {
  cwd: workdir,
  stdio: ['ignore', 'pipe', 'pipe'],
  windowsHide: true,
  detached: process.platform !== 'win32',
});

/* ---------------------------- 看门狗 ---------------------------- */

function triggerKill(reason, message) {
  if (killedBy) return;
  killedBy = reason;
  log(`!! ${message}`);
  log(`!! 最后记录的 conversation_id=${conversationId ?? '(未知)'}`);
  log(`!! 最后一步进度: ${lastProgress}`);
  killTree(child.pid);
  const force = setTimeout(() => {
    if (!finalized) finalize('force');
  }, KILL_FORCE_MS);
  force.unref();
}

const idleTickMs = Math.max(50, Math.min(1000, Math.floor(idleMs / 10)));
const idleTimer = setInterval(() => {
  if (killedBy) return;
  const idle = Date.now() - lastActivityAt;
  if (idle >= idleMs) {
    triggerKill(
      'idle',
      `空闲看门狗触发: 连续 ${(idle / 1000).toFixed(1)}s 无任何 stdout/stderr 数据（阈值 ${opts.idleTimeout}s）`,
    );
  }
}, idleTickMs);

const totalTimer = totalMs === null ? null : setTimeout(() => {
  if (killedBy) return;
  triggerKill(
    'total',
    `总时长硬兜底触发: 已运行 ${((Date.now() - START) / 1000).toFixed(1)}s（阈值 ${opts.maxTimeout}s）`,
  );
}, totalMs + TOTAL_GRACE_MS);

/* ---------------------------- 流式读取 ---------------------------- */

child.stdout.setEncoding('utf8');
child.stdout.on('data', (chunk) => {
  touch();
  stdoutBuf += chunk;
  let idx;
  while ((idx = stdoutBuf.indexOf('\n')) !== -1) {
    const line = stdoutBuf.slice(0, idx).replace(/\r$/, '');
    stdoutBuf = stdoutBuf.slice(idx + 1);
    if (line.trim()) handleLine(line);
  }
});

child.stderr.setEncoding('utf8');
child.stderr.on('data', (chunk) => {
  touch();
  stderrBuf += chunk;
  let idx;
  while ((idx = stderrBuf.indexOf('\n')) !== -1) {
    const line = stderrBuf.slice(0, idx).replace(/\r$/, '');
    stderrBuf = stderrBuf.slice(idx + 1);
    if (line.trim()) {
      stderrTail.push(line);
      if (stderrTail.length > 20) stderrTail.shift();
      lastProgress = `stderr: ${truncate(line, 160)}`;
      log(`stderr: ${truncate(line, 200)}`);
    }
  }
});

/* ---------------------------- 收口 ---------------------------- */

function finalize(how) {
  if (finalized) return;
  finalized = true;
  clearInterval(idleTimer);
  if (totalTimer !== null) clearTimeout(totalTimer);

  // 冲刷残留半行
  if (stdoutBuf.trim()) {
    handleLine(stdoutBuf.trim());
    stdoutBuf = '';
  }
  if (stderrBuf.trim()) {
    stderrTail.push(stderrBuf.trim());
    stderrBuf = '';
  }

  let code;
  let exitReason;
  if (killedBy === 'idle') {
    code = EXIT_IDLE_TIMEOUT;
    exitReason = 'IDLE_TIMEOUT';
  } else if (killedBy === 'total') {
    code = EXIT_TOTAL_TIMEOUT;
    exitReason = 'TOTAL_TIMEOUT';
  } else if (killedBy === 'spawn') {
    code = EXIT_FAIL;
    exitReason = 'SPAWN_ERROR';
  } else if (killedBy === 'signal') {
    code = EXIT_INTERRUPTED;
    exitReason = 'INTERRUPTED';
  } else if (result?.finished_reason === 'print_timeout' || agyExitCode === EXIT_TOTAL_TIMEOUT) {
    code = EXIT_TOTAL_TIMEOUT;
    exitReason = 'PRINT_TIMEOUT';
  } else if (agyExitCode === EXIT_OK && result?.status === 'SUCCESS') {
    code = EXIT_OK;
    exitReason = 'OK';
  } else {
    // 严格收口：除 0/2/3/4/130 外，其他 agy 失败统一返回 1，
    // 避免透传 agy 自身的 2/4/130 与本脚本语义冲突；原始退出码保留在汇总区块。
    code = EXIT_FAIL;
    exitReason = result?.status ? `AGY_${result.status}` : 'AGY_ERROR';
  }

  const elapsed = (Date.now() - START) / 1000;
  const response = typeof result?.response === 'string' ? result.response : '';

  const lines = [];
  lines.push('');
  lines.push('================ AGY 运行汇总 ================');
  lines.push(`conversation_id : ${conversationId ?? '(未知)'}`);
  lines.push(`status          : ${result?.status ?? '(未收到 result 事件)'}`);
  lines.push(`exit_reason     : ${exitReason}`);
  lines.push(
    `agy_exit_code   : ${agyExitCode ?? '(未获取)'}${agySignal ? `  signal=${agySignal}` : ''}`,
  );
  lines.push(`duration        : ${elapsed.toFixed(2)}s（agy 自报 ${fmtSeconds(result?.duration_seconds)}）`);
  lines.push(`usage           : ${fmtUsage(result?.usage)}`);
  if (result?.finished_reason) lines.push(`finished_reason : ${result.finished_reason}`);
  if (result?.error) lines.push(`error           : ${truncate(result.error, 500)}`);
  if (stderrTail.length) lines.push(`stderr_tail     : ${truncate(stderrTail.slice(-3).join(' | '), 500)}`);
  lines.push('----------------------------------------------');
  lines.push('response:');
  lines.push(response.trim() ? response.replace(/\s+$/, '') : '(空)');
  lines.push('==============================================');

  process.exitCode = code;
  const payload = `${lines.join('\n')}\n`;
  const hardExit = setTimeout(() => process.exit(code), 2000);
  hardExit.unref();
  process.stdout.write(payload, () => process.exit(code));
}

child.on('close', (code, signal) => {
  agyExitCode = code;
  agySignal = signal;
  finalize('close');
});

// 轻量兜底：agy 已退出但孙进程占住 stdio 句柄时 'close' 可能迟迟不触发，
// 给短暂宽限后主动冲刷收尾，避免白等一整个空闲超时。
child.on('exit', (code, signal) => {
  if (agyExitCode === null) {
    agyExitCode = code;
    agySignal = signal;
  }
  if (finalized) return;
  log(`agy 进程已退出（code=${code ?? '(null)'}${signal ? ` signal=${signal}` : ''}），等待 stdio 关闭…`);
  const grace = setTimeout(() => {
    if (finalized) return;
    log(`!! stdio 在 ${EXIT_GRACE_MS / 1000}s 内未关闭（可能有孙进程占用句柄），主动收尾`);
    finalize('exit-grace');
  }, EXIT_GRACE_MS);
  grace.unref();
});

child.on('error', (err) => {
  out(`!! 无法启动 AGY（${AGY_BIN}）: ${err.message}`);
  killedBy = killedBy || 'spawn';
  finalize('spawn-error');
});

for (const sig of ['SIGINT', 'SIGTERM']) {
  process.on(sig, () => {
    if (killedBy) return;
    killedBy = 'signal';
    log(`收到 ${sig}，清理子进程树…`);
    log(`!! 最后记录的 conversation_id=${conversationId ?? '(未知)'}`);
    log(`!! 最后一步进度: ${lastProgress}`);
    // 与 triggerKill 一致的强退兜底：pid 有效才清理，并挂强退定时器防止 'close' 不触发导致永久挂起
    if (child.pid) killTree(child.pid);
    const force = setTimeout(() => {
      if (!finalized) finalize('signal-force');
    }, KILL_FORCE_MS);
    force.unref();
  });
}

// 测试钩子：Windows 下无法向进程投递真实 SIGINT，用定时自触发验证信号收口路径
const testSignalMs = Number(process.env.AGY_TEST_SIGNAL_MS);
if (Number.isFinite(testSignalMs) && testSignalMs > 0) {
  const t = setTimeout(() => process.emit('SIGINT'), testSignalMs);
  t.unref();
}
