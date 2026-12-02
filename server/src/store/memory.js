// Session storage: everything lives in this process's memory.
// Used when ENABLE_MYSQL=false. Data is lost when the server restarts.
const { NOW } = require('./common');

module.exports = function memoryStore() {
  const seq = { creds: 0, builds: 0, pushes: 0, conns: 0 };
  const t = { settings: new Map(), creds: [], builds: [], pushes: [], conns: [], hosts: new Map(), deployments: [] };
  const CAP = 500;   // keep memory bounded
  const apply = (row, fields) => { for (const [k, v] of Object.entries(fields)) row[k] = v === NOW ? new Date() : v; return row; };
  const find = (arr, id) => arr.find((x) => x.id === +id) || null;
  const drop = (arr, id) => { const i = arr.findIndex((x) => x.id === +id); if (i >= 0) arr.splice(i, 1); };
  const desc = (arr) => [...arr].sort((a, b) => b.id - a.id);
  const sum = (arr, fn) => arr.reduce((n, x) => n + (fn(x) ? 1 : 0), 0);

  return {
    mode: 'session',
    async init() { /* nothing to prepare */ },
    async ping() { return true; },

    settings: {
      all: async () => Object.fromEntries(t.settings),
      set: async (k, v) => { t.settings.set(k, v); },
    },

    creds: {
      list: async () => [...t.creds].sort((a, b) => a.id - b.id).map((x) => ({ ...x })),
      get: async (id) => { const r = find(t.creds, id); return r ? { ...r } : null; },
      count: async () => t.creds.length,
      add: async (row) => { const r = { id: ++seq.creds, ...row, created_at: new Date() }; t.creds.push(r); return r.id; },
      update: async (id, f) => { const r = find(t.creds, id); if (r) apply(r, f); },
      remove: async (id) => drop(t.creds, id),
      setDefault: async (id) => { t.creds.forEach((c) => { c.is_default = c.id === +id ? 1 : 0; }); },
    },

    builds: {
      add: async (row) => {
        const r = { id: ++seq.builds, status: 'Queued', duration_s: null, log: null, ...row, created_at: new Date() };
        t.builds.push(r); if (t.builds.length > CAP) t.builds.shift(); return r.id;
      },
      update: async (id, f) => { const r = find(t.builds, id); if (r) apply(r, f); },
      get: async (id) => { const r = find(t.builds, id); return r ? { ...r } : null; },
      list: async ({ status, repo, date, q } = {}) => desc(t.builds).filter((b) =>
        (!status || b.status === status) && (!repo || b.repo === repo)
        && (!date || b.created_at.toISOString().slice(0, 10) === date || b.created_at.toLocaleDateString('en-CA') === date)
        && (!q || b.image.toLowerCase().includes(String(q).toLowerCase()) || b.id === (+q || 0)))
        .slice(0, 200).map(({ id, repo: rp, branch, folder, dockerfile, image, tag, status: st, duration_s, created_at }) => ({ id, repo: rp, branch, folder, dockerfile, image, tag, status: st, duration_s, created_at })),
      stats: async () => ({ total: t.builds.length, success: sum(t.builds, (b) => b.status === 'Success'), failed: sum(t.builds, (b) => b.status === 'Failed'), running: sum(t.builds, (b) => b.status === 'Running') }),
      recent: async (n) => desc(t.builds).slice(0, n).map(({ id, repo, branch, image, tag, status, created_at }) => ({ id, repo, branch, image, tag, status, created_at })),
      repos: async (n) => {
        const m = new Map(); t.builds.forEach((b) => { const c = m.get(b.repo); if (!c || c < b.created_at) m.set(b.repo, b.created_at); });
        return [...m].map(([repo, last]) => ({ repo, last })).sort((a, b) => b.last - a.last).slice(0, n);
      },
      failInterrupted: async () => { t.builds.forEach((b) => { if (b.status === 'Queued' || b.status === 'Running') b.status = 'Failed'; }); },
    },

    pushes: {
      add: async (row) => { const r = { id: ++seq.pushes, status: 'Running', log: null, ...row, created_at: new Date() }; t.pushes.push(r); if (t.pushes.length > CAP) t.pushes.shift(); return r.id; },
      update: async (id, f) => { const r = find(t.pushes, id); if (r) apply(r, f); },
      get: async (id) => { const r = find(t.pushes, id); return r ? { ...r } : null; },
    },

    conns: {
      list: async () => desc(t.conns).map((x) => ({ ...x })),
      get: async (id) => { const r = find(t.conns, id); return r ? { ...r } : null; },
      byName: async (name, exceptId) => { const r = t.conns.find((c) => c.name === name && c.id !== +exceptId); return r ? { id: r.id } : null; },
      add: async (row) => {
        const r = { id: ++seq.conns, passphrase_enc: null, key_filename: null, status: 'Not Tested', status_detail: null, last_tested: null, ...row, created_at: new Date() };
        apply(r, {}); if (r.last_tested === NOW) r.last_tested = new Date(); t.conns.push(r); return r.id;
      },
      update: async (id, f) => { const r = find(t.conns, id); if (r) apply(r, f); },
      remove: async (id) => drop(t.conns, id),
    },

    hosts: {
      get: async (host, port) => { const k = t.hosts.get(`${host}:${port}`); return k ? { ...k } : null; },
      all: async () => [...t.hosts.values()].map((x) => ({ ...x })),
      put: async (host, port, key_type, fingerprint) => { t.hosts.set(`${host}:${port}`, { host, port, key_type, fingerprint, trusted_at: new Date() }); },
      remove: async (host, port) => { t.hosts.delete(`${host}:${port}`); },
    },

    cd: {
      summary: async () => ({
        connections: { total: t.conns.length, connected: sum(t.conns, (c) => c.status === 'Connected'), disconnected: sum(t.conns, (c) => c.status === 'Disconnected' || c.status === 'Authentication Failed'), notTested: sum(t.conns, (c) => c.status === 'Not Tested') },
        deployments: { total: t.deployments.length, success: sum(t.deployments, (d) => d.status === 'Success'), failed: sum(t.deployments, (d) => d.status === 'Failed') },
        servers: desc(t.conns).slice(0, 8).map(({ id, name, host, port, status, status_detail, last_tested }) => ({ id, name, host, port, status, status_detail, last_tested })),
        recent: desc(t.deployments).slice(0, 8).map(({ id, image_ref, status, created_at }) => ({ id, image_ref, status, created_at })),
      }),
    },

    activity: async () => {
      const rows = [
        ...desc(t.builds).slice(0, 10).map((b) => ({ kind: 'build', title: `Build #${b.id} ${b.image}:${b.tag}`, status: b.status, ts: b.created_at })),
        ...desc(t.pushes).slice(0, 10).map((p) => ({ kind: 'push', title: `Push ${p.image_ref}`, status: p.status, ts: p.created_at })),
        ...t.conns.filter((c) => c.last_tested).sort((a, b) => b.last_tested - a.last_tested).slice(0, 10).map((c) => ({ kind: 'connection', title: `Tested ${c.name}`, status: c.status, ts: c.last_tested })),
        ...desc(t.deployments).slice(0, 10).map((d) => ({ kind: 'deployment', title: `Deployment ${d.image_ref}`, status: d.status, ts: d.created_at })),
      ];
      return rows.sort((a, b) => b.ts - a.ts).slice(0, 15);
    },

    logOf: async (kind, id) => { const r = find(kind === 'build' ? t.builds : t.pushes, id); return r ? { status: r.status, log: r.log } : null; },
  };
};
