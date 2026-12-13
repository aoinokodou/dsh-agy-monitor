// Read-only AGY job projection. This source is concatenated with parser.js and monitor.js.
function createPlugin(React) {
  const h = React.createElement;
  const NS = 'agyMonitor';
  const ID = 'dsh-agy-monitor';
  const zh = {
    title: 'AGY Monitor', description: '查看当前会话的 AGY 作业', subtitle: '当前会话 · 只读监控', empty: '暂无 AGY 作业', emptyHint: '此会话启动 AGY 后，运行状态会显示在这里。',
    job: '作业', started: '开始', elapsed: '时长', activity: '最后活动', session: 'AGY 会话', timeline: '最新事件', noEvents: '等待事件', usage: 'Token 用量', input: '输入', output: '输出', thinking: '思考', cache: '缓存读取', total: '合计', answer: '回答', copy: '复制', copied: '已复制', copyFailed: '复制失败', gap: '输出有截断，信息可能不完整', observationError: '观察作业时出错，信息可能不完整', incomplete: '作业已结束，但未收到完整运行汇总', watchError: '无法观察此会话的作业',
    running: '运行中', stopping: '停止中', success: '已完成', failed: '失败', timeout: '超时', cancelled: '已中断', incompleteStatus: '未完整', unknown: '未知', local: '本地时间', openPanel: '打开完整面板', summary: 'AGY 作业概览', jobCount: '个 AGY 任务', ended: '已结束'
  };
  const en = {
    title: 'AGY Monitor', description: 'View AGY jobs in this session', subtitle: 'Current session · read only', empty: 'No AGY jobs yet', emptyHint: 'AGY jobs started in this session will appear here.',
    job: 'Job', started: 'Started', elapsed: 'Duration', activity: 'Last activity', session: 'AGY session', timeline: 'Recent events', noEvents: 'Waiting for events', usage: 'Token usage', input: 'Input', output: 'Output', thinking: 'Thinking', cache: 'Cache read', total: 'Total', answer: 'Response', copy: 'Copy', copied: 'Copied', copyFailed: 'Copy failed', gap: 'Output was truncated; information may be incomplete', observationError: 'Could not fully observe this job', incomplete: 'Job ended without a complete summary', watchError: 'Unable to observe this session’s jobs',
    running: 'Running', stopping: 'Stopping', success: 'Completed', failed: 'Failed', timeout: 'Timed out', cancelled: 'Cancelled', incompleteStatus: 'Incomplete', unknown: 'Unknown', local: 'Local time', openPanel: 'Open full panel', summary: 'AGY jobs overview', jobCount: 'AGY jobs', ended: 'Finished'
  };
  const css = `
.agym{box-sizing:border-box;height:100%;min-height:0;min-width:0;overflow:auto;color:var(--dsw-alias-label-primary,#ddd);background:var(--dsw-alias-bg-base,transparent);font-size:var(--dsh-content-font-size-secondary,13px);line-height:1.45}
.agym *{box-sizing:border-box}.agym-wrap{max-width:640px;margin:auto;padding:16px 12px 24px}.agym-head{display:flex;align-items:center;gap:10px;margin-bottom:16px}.agym-mark{width:34px;height:34px;flex:none;display:grid;place-items:center;border-radius:11px;color:#fff;background:linear-gradient(135deg,#7c72ef,#49a9c4);font-weight:800;font-size:15px}.agym-title{font-weight:700;font-size:14px;letter-spacing:.01em}.agym-sub,.agym-muted{color:var(--dsw-alias-label-secondary,#9296a0);font-size:12px}.agym-empty{padding:42px 12px;text-align:center;border:1px dashed var(--dsw-alias-border-l3,#7776);border-radius:12px}.agym-empty-icon{font-size:25px;color:#8d83e8;margin-bottom:9px}.agym-empty strong{display:block;margin-bottom:5px}.agym-list{display:grid;gap:10px}.agym-card{min-width:0;border:1px solid var(--dsw-alias-border-l3,#7775);border-radius:12px;padding:12px;background:var(--dsw-alias-bg-base,transparent)}.agym-row{display:flex;align-items:center;justify-content:space-between;gap:8px;min-width:0}.agym-job{font-weight:700;overflow-wrap:anywhere}.agym-badge{flex:none;border-radius:20px;padding:3px 8px;font-size:11px;font-weight:650;color:#7770d9;background:rgba(122,111,230,.12)}.agym-badge.success{color:#36a27d;background:rgba(53,160,120,.12)}.agym-badge.failed,.agym-badge.timeout,.agym-badge.incomplete{color:#d07d53;background:rgba(208,125,83,.12)}.agym-badge.cancelled{color:var(--dsw-alias-label-secondary,#9296a0)}.agym-dot{display:inline-block;width:6px;height:6px;border-radius:50%;background:currentColor;margin-right:5px;vertical-align:middle}.agym-metrics{display:grid;grid-template-columns:repeat(auto-fit,minmax(88px,1fr));gap:10px;margin:13px 0}.agym-metric span{display:block;color:var(--dsw-alias-label-secondary,#9296a0);font-size:11px}.agym-metric strong{display:block;font-size:12px;font-weight:600;overflow-wrap:anywhere;margin-top:2px}.agym-section{border-top:1px solid var(--dsw-alias-border-l3,#7775);padding-top:10px;margin-top:10px}.agym-caption{font-size:11px;letter-spacing:.02em;font-weight:700;color:var(--dsw-alias-label-secondary,#9296a0);margin-bottom:7px}.agym-session{overflow-wrap:anywhere;font-family:ui-monospace,monospace;font-size:11px}.agym-event{display:flex;gap:9px;padding:3px 0;min-width:0}.agym-time{font-family:ui-monospace,monospace;font-size:11px;color:var(--dsw-alias-label-secondary,#9296a0);flex:none}.agym-event-text{min-width:0;overflow-wrap:anywhere}.agym-event-detail{color:var(--dsw-alias-label-secondary,#9296a0);font-size:11px}.agym-usage{display:flex;flex-wrap:wrap;gap:5px}.agym-chip{padding:3px 7px;border-radius:6px;background:var(--dsw-alias-bg-subtle,rgba(128,128,128,.1));font-size:11px}.agym-warning{margin-top:8px;border-radius:7px;padding:7px 8px;color:#c67b4c;background:rgba(210,140,75,.11);font-size:12px;overflow-wrap:anywhere}.agym details summary{cursor:pointer;font-weight:650}.agym-answer{white-space:pre-wrap;overflow-wrap:anywhere;max-height:300px;overflow:auto;margin:9px 0;font:inherit}.agym-copy{font:inherit;font-size:11px;color:inherit;background:transparent;border:1px solid var(--dsw-alias-border-l3,#7778);border-radius:6px;padding:4px 8px;cursor:pointer}.agym-copy:focus-visible,.agym summary:focus-visible{outline:2px solid #8a7de8;outline-offset:2px}
`;
  function clock(value) {
    if (typeof value !== 'number' || !Number.isFinite(value)) return '—';
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? '—' : date.toLocaleString();
  }
  function duration(start, end) {
    if (!Number.isFinite(start) || !Number.isFinite(end)) return '—';
    const seconds = Math.max(0, Math.floor((end - start) / 1000));
    const hours = Math.floor(seconds / 3600), minutes = Math.floor(seconds % 3600 / 60);
    return hours ? `${hours}h ${String(minutes).padStart(2, '0')}m ${String(seconds % 60).padStart(2, '0')}s` : `${minutes}m ${String(seconds % 60).padStart(2, '0')}s`;
  }
  function Card({ card, now, t }) {
    const [copied, setCopied] = React.useState('');
    const running = card.status === 'running' || card.status === 'stopping';
    const elapsed = !running && typeof card.duration === 'string' && card.duration ? card.duration : duration(card.startedAt, running ? now : card.finishedAt);
    const metrics = [[t('started'), clock(card.startedAt)], [t('elapsed'), elapsed], [t('activity'), clock(card.lastAt)]];
    const usage = [['input_tokens', 'input'], ['output_tokens', 'output'], ['thinking_tokens', 'thinking'], ['cache_read_tokens', 'cache'], ['total_tokens', 'total']].filter(([key]) => card.usage && Number.isFinite(card.usage[key]));
    const events = Array.isArray(card.events) ? card.events.slice(-8).reverse() : [];
    return h('article', { className: 'agym-card' },
      h('div', { className: 'agym-row' }, h('div', { className: 'agym-job' }, t('job'), ' #', String(card.id)), h('span', { className: 'agym-badge ' + card.status }, h('span', { className: 'agym-dot' }), t(card.status === 'incomplete' ? 'incompleteStatus' : ['running','stopping','success','failed','timeout','cancelled'].includes(card.status) ? card.status : 'unknown'))),
      h('div', { className: 'agym-metrics' }, metrics.map(([label, value]) => h('div', { className: 'agym-metric', key: label }, h('span', null, label), h('strong', { title: label === t('started') || label === t('activity') ? t('local') : undefined }, value)))),
      card.conversationId ? h('div', { className: 'agym-section' }, h('div', { className: 'agym-caption' }, t('session')), h('div', { className: 'agym-session' }, card.conversationId)) : null,
      h('div', { className: 'agym-section' }, h('div', { className: 'agym-caption' }, t('timeline')), events.length ? events.map((event, index) => h('div', { className: 'agym-event', key: index }, h('span', { className: 'agym-time' }, event.time), h('span', { className: 'agym-event-text' }, event.label, event.tool ? h('span', { className: 'agym-event-detail' }, ' · ', event.tool, event.phase ? ' / ' + event.phase : '', event.duration ? ' · ' + event.duration : '') : null))) : h('div', { className: 'agym-muted' }, t('noEvents'))),
      usage.length ? h('div', { className: 'agym-section' }, h('div', { className: 'agym-caption' }, t('usage')), h('div', { className: 'agym-usage' }, usage.map(([key, label]) => h('span', { className: 'agym-chip', key }, t(label), ' ', card.usage[key].toLocaleString())))) : null,
      card.gap ? h('div', { className: 'agym-warning' }, t('gap')) : null,
      card.observationError ? h('div', { className: 'agym-warning' }, t('observationError')) : null,
      card.status === 'incomplete' ? h('div', { className: 'agym-warning' }, t('incomplete')) : null,
      card.error ? h('div', { className: 'agym-warning' }, card.error) : null,
      card.response ? h('details', { className: 'agym-section' }, h('summary', null, t('answer')), h('div', { className: 'agym-answer' }, card.response), h('button', { className: 'agym-copy', type: 'button', onClick: async () => { try { await navigator.clipboard.writeText(card.response); setCopied('copied'); } catch (_) { setCopied('copyFailed'); } } }, t(copied || 'copy'))) : null
    );
  }
  function Monitor({ sessionId, t, useCards }) {
    const { cards, failed } = useCards(sessionId);
    const [now, setNow] = React.useState(() => Date.now());
    const ticking = cards.some(card => card.status === 'running' || card.status === 'stopping');
    React.useEffect(() => { if (!ticking) return; setNow(Date.now()); const timer = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(timer); }, [ticking]);
    return h('div', { className: 'agym' }, h('style', null, css), h('div', { className: 'agym-wrap' },
      h('header', { className: 'agym-head' }, h('div', { className: 'agym-mark', 'aria-hidden': true }, 'A'), h('div', null, h('div', { className: 'agym-title' }, t('title')), h('div', { className: 'agym-sub' }, t('subtitle')))),
      failed ? h('div', { className: 'agym-warning', role: 'status' }, t('watchError')) : cards.length ? h('div', { className: 'agym-list' }, cards.map(card => h(Card, { key: String(card.id), card, now, t }))) : h('div', { className: 'agym-empty' }, h('div', { className: 'agym-empty-icon', 'aria-hidden': true }, '◌'), h('strong', null, t('empty')), h('div', { className: 'agym-muted' }, t('emptyHint')))
    ));
  }
  return {
    inject: ['jobs', 'slots', 'locale', 'sidebarRightTabs', 'sidebarRight'],
    apply(ctx) {
      const t = ctx.locale.bind(NS);
      // One watcher per session, shared by the header and any visible pane.
      const sessions = new Map();
      function useCards(sessionId) {
        const [state, setState] = React.useState({ sessionId, cards: [], failed: false });
        React.useEffect(() => {
          if (!sessionId) return;
          let entry = sessions.get(sessionId);
          if (!entry) {
            entry = { cards: [], failed: false, listeners: new Set(), release: () => {} };
            sessions.set(sessionId, entry);
            try { entry.release = watchAgy(ctx.jobs, sessionId, cards => { entry.cards = cards; for (const notify of entry.listeners) notify(); }); }
            catch (_) { entry.failed = true; }
          }
          const current = entry;
          const update = () => setState({ sessionId, cards: current.cards, failed: current.failed });
          current.listeners.add(update); update();
          return () => { current.listeners.delete(update); if (!current.listeners.size) { sessions.delete(sessionId); current.release(); } };
        }, [sessionId]);
        return state.sessionId === sessionId ? state : { cards: [], failed: false };
      }
      function JobRow({ card, now, t }) {
        const [expanded, setExpanded] = React.useState(false);
        const active = card.status === 'running' || card.status === 'stopping';
        const event = Array.isArray(card.events) && card.events.length ? card.events[card.events.length - 1] : null;
        const status = card.status === 'incomplete' ? 'incompleteStatus'
          : ['running', 'stopping', 'success', 'failed', 'timeout', 'cancelled'].includes(card.status) ? card.status : 'unknown';
        const seconds = !active && /^\d+(?:\.\d+)?s$/.test(card.duration || '') ? Math.round(parseFloat(card.duration)) : null;
        const elapsed = seconds !== null ? seconds + 's' : duration(card.startedAt, active ? now : card.finishedAt);
        const preview = typeof card.response === 'string' ? card.response.replace(/\s+/g, ' ').trim() : '';
        const shortPreview = preview.length > 80 ? preview.slice(0, 79) + '…' : preview;
        const suffix = String(card.id).slice(-6);
        const summary = active
          ? event ? [event.label, event.tool, event.phase].filter(Boolean).join(' · ') : t(status) + ' · #' + suffix
          : card.status === 'success' && shortPreview ? shortPreview : t(status) + ' · #' + suffix;
        const usage = [['input_tokens', 'input'], ['output_tokens', 'output'], ['thinking_tokens', 'thinking'], ['cache_read_tokens', 'cache'], ['total_tokens', 'total']]
          .filter(([key]) => card.usage && Number.isFinite(card.usage[key]));
        return h('article', { className: 'agyh-item', 'data-agy-job': String(card.id) },
          h('button', { type: 'button', className: 'agyh-row', 'data-agy-job-toggle': String(card.id),
            'aria-expanded': expanded, onClick: () => setExpanded(value => !value) },
            h('span', { className: 'agyh-state ' + card.status, 'aria-hidden': true }),
            h('span', { className: 'agyh-kind' }, 'AGY'),
            h('span', { className: 'agyh-summary', title: summary }, summary),
            h('span', { className: 'agyh-elapsed' }, elapsed),
            h('span', { className: 'agyh-row-arrow', 'aria-hidden': true },
              h('svg', { width: 12, height: 12, viewBox: '0 0 12 12', fill: 'none', stroke: 'currentColor', strokeWidth: 1.2 },
                h('path', { d: expanded ? 'M3 7.5 6 4.5 9 7.5' : 'M3 4.5 6 7.5 9 4.5', strokeLinecap: 'round', strokeLinejoin: 'round' })))),
          expanded ? h('div', { className: 'agyh-detail', 'data-agy-job-detail': String(card.id) },
            h('div', null, t('job'), ' #', String(card.id), ' · ', t(status)),
            card.conversationId ? h('div', null, t('session'), ': ', card.conversationId) : null,
            event ? h('div', null, event.time, ' · ', event.label,
              event.tool ? ' · ' + event.tool : '', event.phase ? ' / ' + event.phase : '', event.duration ? ' · ' + event.duration : '') : null,
            usage.length ? h('div', null, t('usage'), ': ', usage.map(([key, label]) => t(label) + ' ' + card.usage[key].toLocaleString()).join(' · ')) : null,
            card.response ? h('div', { className: 'agyh-answer' }, card.response) : null,
            card.gap ? h('div', null, t('gap')) : null,
            card.observationError ? h('div', null, t('observationError')) : null,
            card.error ? h('div', null, card.error) : null) : null);
      }
      function JobGroup({ name, title, cards, now, t, openPanel }) {
        const [expanded, setExpanded] = React.useState(true);
        if (!cards.length) return null;
        return h('section', { className: 'agyh-group', 'data-agy-group': name },
          h('div', { className: 'agyh-group-head' },
            h('button', { type: 'button', className: 'agyh-group-toggle', 'data-agy-group-toggle': name,
              'aria-expanded': expanded, onClick: () => setExpanded(value => !value) },
              h('svg', { width: 12, height: 12, viewBox: '0 0 12 12', fill: 'none', stroke: 'currentColor', strokeWidth: 1, 'aria-hidden': true },
                h('path', { d: expanded ? 'M3 4.5 6 7.5 9 4.5' : 'M4.5 3 7.5 6 4.5 9', strokeLinecap: 'round', strokeLinejoin: 'round' })),
              h('span', null, title), h('span', { className: 'agyh-count' }, cards.length)),
            openPanel ? h('button', { type: 'button', className: 'agyh-open', 'data-agy-open-panel': '', onClick: openPanel }, t('openPanel')) : null),
          expanded ? h('div', { 'data-agy-group-content': name },
            cards.map(card => h(JobRow, { key: String(card.id), card, now, t }))) : null);
      }
      function HeaderView({ sessionId, t: translate, cards, watchFailed }) {
        const [open, setOpen] = React.useState(false);
        const [pinned, setPinned] = React.useState(false);
        const [now, setNow] = React.useState(() => Date.now());
        const button = React.useRef(null), popup = React.useRef(null), leaveTimer = React.useRef(null);
        const pinnedRef = React.useRef(false);
        pinnedRef.current = pinned;
        function cancelLeave() { if (leaveTimer.current !== null) clearTimeout(leaveTimer.current); leaveTimer.current = null; }
        function leave() { cancelLeave(); leaveTimer.current = setTimeout(() => { if (!pinnedRef.current) setOpen(false); }, 180); }
        function close() { cancelLeave(); setOpen(false); setPinned(false); }
        React.useEffect(() => () => cancelLeave(), []);
        React.useEffect(() => { if (!cards.length || watchFailed) close(); }, [cards.length, watchFailed]);
        React.useEffect(() => {
          if (!open || !cards.length || watchFailed) return;
          const element = popup.current, anchor = button.current;
          if (!element || !anchor) return;
          function position() {
            const rect = anchor.getBoundingClientRect(), width = Math.min(500, Math.max(0, window.innerWidth - 16));
            element.style.width = width + 'px';
            element.style.left = Math.max(8, Math.min(window.innerWidth - width - 8, rect.left)) + 'px';
            const below = window.innerHeight - rect.bottom - 8;
            const above = rect.top - 8;
            const maxHeight = Math.max(80, Math.min(480, Math.max(below, above) - 8));
            element.style.maxHeight = maxHeight + 'px';
            element.style.top = (below >= Math.min(240, maxHeight) || below >= above ? rect.bottom + 6 : Math.max(8, rect.top - Math.min(element.scrollHeight, maxHeight) - 6)) + 'px';
          }
          // Set the native attribute directly: React 18 predates the popover DOM prop.
          element.setAttribute('popover', 'manual');
          try { if (!element.matches(':popover-open')) element.showPopover(); } catch (_) { return; }
          position();
          const outside = event => { if (!element.contains(event.target) && !anchor.contains(event.target)) close(); };
          const key = event => { if (event.key === 'Escape') { event.preventDefault(); close(); anchor.focus(); } };
          document.addEventListener('pointerdown', outside, true); document.addEventListener('keydown', key, true);
          window.addEventListener('resize', position); window.addEventListener('scroll', position, true);
          return () => { document.removeEventListener('pointerdown', outside, true); document.removeEventListener('keydown', key, true); window.removeEventListener('resize', position); window.removeEventListener('scroll', position, true); try { if (element.matches(':popover-open')) element.hidePopover(); } catch (_) {} };
        }, [open, cards.length, watchFailed]);
        React.useEffect(() => { if (!open || !cards.some(card => card.status === 'running' || card.status === 'stopping')) return; setNow(Date.now()); const timer = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(timer); }, [open, cards]);
        const hasPreview = cards.length > 0 && !watchFailed;
        const running = cards.filter(card => card.status === 'running' || card.status === 'stopping').length;
        const failed = cards.filter(card => ['failed', 'timeout'].includes(card.status)).length;
        const completed = cards.filter(card => card.status === 'success').length;
        const counts = `${translate('running')} ${running} / ${translate('failed')} ${failed} / ${translate('success')} ${completed}`;
        return h(React.Fragment, null,
          h('style', null, `
.agyh-button { font:12px/18px inherit; font-family:inherit; font-size:12px; line-height:18px; display:inline-flex; flex-shrink:0; align-items:center; gap:4px; min-height:28px; padding:3px 2px; color:var(--dsw-alias-label-tertiary,#888); background:transparent; border:0; border-radius:var(--dsw-radius-sm,5px); cursor:pointer; white-space:nowrap }
.agyh-button:hover,.agyh-button[aria-expanded=true] { color:var(--dsw-alias-label-secondary,#777); background:var(--dsw-alias-interactive-bg-hover,rgba(128,128,128,.08)) }
.agyh-button:focus-visible,.agyh-pop button:focus-visible { outline:2px solid #8a7de8; outline-offset:1px }
@container (max-width: 460px) {
  .agyh-button { box-sizing:border-box; width:28px; height:28px; padding:0; justify-content:center; color:var(--dsw-alias-label-secondary,#888) }
  .agyh-button .agyh-label { display:none }
  .agyh-button svg { width:15px; height:15px }
  .agyh-button:active { background:var(--dsw-alias-interactive-bg-active,rgba(128,128,128,.12)) }
}
.agyh-pop[popover] { --agyh-surface:#edf3f8; --agyh-text:#485462; --agyh-muted:#87929d; --agyh-border:#d9e3ec; position:fixed; inset:auto; margin:0; padding:0; overflow:auto; box-sizing:border-box; border:1px solid var(--dsw-alias-border-l1,#ddd); border-radius:12px; background:var(--agyh-surface); color:var(--agyh-text); box-shadow:var(--dsw-elevation-prominent,0 12px 36px #0003); font:12px/1.45 system-ui,sans-serif }
body[data-ds-dark-theme] .agyh-pop[popover] { --agyh-surface:#252630; --agyh-text:#eeeef3; --agyh-muted:#b1b1bd; --agyh-border:#454650 }
.agyh-pop * { box-sizing:border-box }
.agyh-head { position:sticky; top:0; z-index:1; background:var(--agyh-surface); padding:10px 12px; display:flex; justify-content:space-between; gap:8px; align-items:center; border-bottom:1px solid var(--agyh-border) }
.agyh-head strong { font-size:12px; font-weight:600 }
.agyh-open,.agyh-group-toggle,.agyh-row { font:inherit; color:inherit; background:transparent; border:0; cursor:pointer }
.agyh-open { color:var(--dsw-alias-label-secondary,var(--agyh-muted)); font-size:11px }
.agyh-groups { padding:4px }
.agyh-group + .agyh-group { border-top:1px solid var(--agyh-border); margin-top:4px; padding-top:4px }
.agyh-group-head { display:flex; align-items:center; min-height:25px; padding:0 7px }
.agyh-group-toggle { flex:1; min-width:0; display:flex; align-items:center; gap:4px; text-align:left; padding:4px 0; color:var(--dsw-alias-label-tertiary,var(--agyh-muted)); font-size:11px; border-radius:5px }
.agyh-group-toggle:hover,.agyh-row:hover { background:var(--dsw-alias-interactive-bg-hover,rgba(128,128,128,.09)) }
.agyh-count { color:var(--agyh-muted) }
.agyh-item { min-width:0 }
.agyh-row { width:100%; min-height:31px; display:flex; align-items:center; gap:6px; text-align:left; padding:4px 7px; border-radius:6px }
.agyh-state { width:6px; height:6px; border-radius:50%; flex:none; background:#93939f }
.agyh-state.running,.agyh-state.stopping { background:#8176db }
.agyh-state.success { background:#39a37a }
.agyh-state.failed,.agyh-state.timeout { background:#d07d53 }
.agyh-kind,.agyh-elapsed { flex:none; color:var(--agyh-muted); font-size:11px }
.agyh-kind { color:#6687ab; font-size:10px }
.agyh-summary { min-width:0; flex:1; color:var(--agyh-muted); overflow:hidden; text-overflow:ellipsis; white-space:nowrap }
.agyh-row-arrow { width:22px; height:22px; flex:none; display:grid; place-items:center; border:1px solid #9bbaf2; border-radius:6px; color:#779be0 }
.agyh-chevron { flex:none; width:14px; color:var(--agyh-muted); text-align:center; font-size:15px }
.agyh-detail { margin:2px 7px 6px 20px; padding:8px; border-radius:6px; background:var(--dsw-alias-interactive-bg-hover,rgba(128,128,128,.08)); color:var(--agyh-muted); font-size:11px; overflow-wrap:anywhere; display:grid; gap:4px }
.agyh-answer { white-space:pre-wrap; max-height:180px; overflow:auto; color:var(--agyh-text) }
`),
          h('button', { ref: button, type: 'button', className: 'agyh-button', 'data-agy-header': '', 'aria-label': hasPreview ? `${cards.length} ${translate('jobCount')} · ${counts}` : `${translate('title')} · ${translate('openPanel')}`, title: hasPreview ? translate('summary') : `${translate('title')} · ${translate('openPanel')}`, 'aria-haspopup': hasPreview ? 'dialog' : undefined, 'aria-expanded': hasPreview ? open : undefined, onPointerEnter: event => { if (hasPreview && event.pointerType === 'mouse') { cancelLeave(); setOpen(true); } }, onPointerLeave: event => { if (event.pointerType === 'mouse') leave(); }, onClick: () => { cancelLeave(); if (!hasPreview) { close(); ctx.sidebarRight.openTab('agy-monitor'); } else if (pinned) close(); else { setPinned(true); setOpen(true); } } }, h('svg', { 'aria-hidden': true, width: 14, height: 14, viewBox: '0 0 16 16', fill: 'none', stroke: 'currentColor', strokeWidth: 1.3 },
            h('path', { d: 'M2.5 4.5 8 1.8l5.5 2.7L8 7.2 2.5 4.5Zm0 3L8 10.2l5.5-2.7M2.5 10.5 8 13.2l5.5-2.7', strokeLinejoin: 'round' })),
          h('span', { className: 'agyh-label', 'data-agy-header-label': '' }, hasPreview ? `${cards.length} ${translate('jobCount')}` : 'AGY')),
          hasPreview ? h('div', { ref: node => { popup.current = node; if (node) node.setAttribute('popover', 'manual'); }, className: 'agyh-pop', 'data-agy-popover': '', role: 'dialog', 'aria-label': translate('summary'), onPointerEnter: cancelLeave, onPointerLeave: event => { if (event.pointerType === 'mouse') leave(); } },
            h('div', { className: 'agyh-groups' },
              h(JobGroup, { name: 'running', title: translate('running'), cards: cards.filter(card => card.status === 'running' || card.status === 'stopping'), now, t: translate, openPanel: () => { close(); ctx.sidebarRight.openTab('agy-monitor'); } }),
              h(JobGroup, { name: 'ended', title: translate('ended'), cards: cards.filter(card => card.status !== 'running' && card.status !== 'stopping'), now, t: translate, openPanel: running ? undefined : () => { close(); ctx.sidebarRight.openTab('agy-monitor'); } }))
          ) : null
        );
      }
      function Header(props) {
        const state = useCards(props.sessionId);
        if (!props.sessionId || state.failed || !state.cards.length) return null;
        return h(HeaderView, { key: String(props.sessionId), sessionId: props.sessionId, t: props.t, cards: state.cards, watchFailed: state.failed });
      }
      function Body({ sessionId, useTabInfo, t: translate }) {
        const { tab } = useTabInfo();
        return tab.visible && sessionId ? h(Monitor, { key: String(sessionId), sessionId, t: translate, useCards }) : null;
      }
      ctx.effect(() => ctx.slots.inject('conversation.session.header.actions', () => ctx.slots.register({ name: 'conversation.session.header.actions', id: 'agy-monitor', order: 21, locale: NS }, Header)), 'agy-monitor: header');
      ctx.effect(() => ctx.locale.register(NS, { zh, en }), 'agy-monitor: dictionaries');
      ctx.effect(() => ctx.sidebarRightTabs.register({ id: ID, kind: 'agy-monitor', title: () => t('title'), guide: [{ id: 'monitor', order: 70, title: () => t('title'), description: () => t('description') }] }), 'agy-monitor: tab type');
      ctx.effect(() => ctx.slots.inject('sidebar.right.pane.tab', () => ctx.slots.register({ name: 'sidebar.right.pane.tab', key: ID, locale: NS }, Body)), 'agy-monitor: tab body');
    }
  };
}
