// Read-only projection of this session's run-agy wrapper jobs.
const AGY_COMMAND = /^\s*(?:node(?:\.exe)?|"[^"\r\n]*[\\/]node(?:\.exe)?"|'[^'\r\n]*[\\/]node(?:\.exe)?')\s+(?:"(?:[^"\r\n]*[\\/])?run-agy\.mjs"|'(?:[^'\r\n]*[\\/])?run-agy\.mjs'|(?:[^\s"';&|]*[\\/])?run-agy\.mjs)(?=\s|$)/i;

export function watchAgy(jobs, sessionId, onChange, parse = parseAgy) {
  if (typeof sessionId !== 'string' || sessionId.trim() === '') throw new TypeError('sessionId must be a non-empty string');
  const entries = new Map();
  let disposed = false;
  let reconciling = false;
  let pending = false;
  let releaseRows = () => {};
  const blank = () => ({ conversationId: null, events: [], status: 'running', duration: '', usage: { input_tokens: null, output_tokens: null, thinking_tokens: null, cache_read_tokens: null, total_tokens: null }, response: '', error: '' });
  const validTime = value => typeof value === 'number' && Number.isFinite(value) ? value : null;

  function update() {
    if (disposed) return;
    if (reconciling) { pending = true; return; }
    reconciling = true;
    try {
      do {
        pending = false;
        const snapshot = jobs.state.getSnapshot();
        const rows = (snapshot.rows[String(sessionId)] || []).filter(row => row.owner === sessionId && typeof row.label === 'string' && AGY_COMMAND.test(row.label));
        const ids = new Set(rows.map(row => String(row.id)));
        for (const [id, entry] of entries) {
          if (!ids.has(id)) { entries.delete(id); entry.release(); }
        }
        for (const row of rows) {
          const id = String(row.id);
          let entry = entries.get(id);
          if (!entry) {
            entry = { release: () => {}, parsed: null, gap: false, lastView: undefined };
            entries.set(id, entry);
            entry.release = jobs.observe(sessionId, row.id);
          }
          const view = snapshot.observed[id];
          entry.gap ||= !view && (row.output?.earliest ?? 0) > 0;
          if (view && view !== entry.lastView) {
            entry.lastView = view;
            entry.gap ||= !!view.gapBefore;
            if (!entry.gap) {
              const parsed = parse(view.text);
              if (parsed) entry.parsed = parsed;
            }
          }
        }
        const cards = rows.map(row => {
          const entry = entries.get(String(row.id));
          const view = snapshot.observed[String(row.id)];
          const parsed = entry.parsed || blank();
          const terminal = row.status !== 'running' && row.status !== 'stopping';
          const observationError = !!view?.error;
          let status = row.status === 'stopping' ? 'stopping' : 'running';
          if (parsed.status === 'timeout') status = 'timeout';
          else if (row.status === 'failed') status = 'failed';
          else if (row.status === 'killed') status = 'cancelled';
          else if (parsed.status !== 'running') status = parsed.status;
          else if (terminal) status = 'incomplete';
          const startedAt = validTime(row.startedAt);
          const finishedAt = validTime(row.finishedAt);
          let lastAt = finishedAt;
          if (lastAt === null && startedAt !== null) {
            lastAt = startedAt;
            for (const event of parsed.events || []) {
              const match = /^(\d+):(\d{2})$/.exec(event.time || '');
              if (match && Number(match[2]) < 60) {
                const time = startedAt + (Number(match[1]) * 60 + Number(match[2])) * 1000;
                if (Number.isSafeInteger(time)) lastAt = Math.max(lastAt, time);
              }
            }
          }
          return { ...parsed, id: row.id, startedAt, finishedAt, lastAt, gap: entry.gap, observationError, status };
        });
        // Sort the new array only: live first, then descending start time within each group.
        const live = card => card.status === 'running' || card.status === 'stopping';
        cards.sort((a, b) => {
          if (live(a) !== live(b)) return live(a) ? -1 : 1;
          return a.startedAt === null ? (b.startedAt === null ? 0 : 1)
            : b.startedAt === null ? -1 : b.startedAt - a.startedAt;
        });
        onChange(cards);
      } while (pending && !disposed);
    } finally { reconciling = false; }
  }

  const unsubscribe = jobs.state.subscribe(update);
  try {
    releaseRows = jobs.watchRows(sessionId);
    update();
  } catch (error) {
    disposed = true;
    unsubscribe();
    releaseRows();
    for (const entry of entries.values()) entry.release();
    throw error;
  }
  return () => {
    if (disposed) return;
    disposed = true;
    unsubscribe();
    for (const entry of entries.values()) entry.release();
    entries.clear();
    releaseRows();
  };
}
