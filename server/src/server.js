require('dotenv').config();
const express = require('express');
const cors = require('cors');
const fs = require('fs/promises');
const path = require('path');
const os = require('os');
const crypto = require('crypto');
const { db, encrypt, decrypt, run, redact } = require('./lib');
const migrate = require('./migrate');

const app = express();
app.use(express.json({ limit: '100kb' }));
app.use(cors({ origin: process.env.CORS_ORIGIN || '*' }));

// ---------- helpers ----------
const httpErr = (status, message) => Object.assign(new Error(message), { status });
const h = (fn) => (req, res, next) => fn(req, res).catch(next);
const RE = {
  url: /^(git@[\w.-]+:[\w./-]+|https:\/\/[\w.-]+\/[\w./-]+)$/,
  branch: /^[\w][\w./-]{0,100}$/,
  image: /^[a-z0-9]+([._-][a-z0-9]+)*(\/[a-z0-9]+([._-][a-z0-9]+)*)*$/,
  tag: /^[\w][\w.-]{0,127}$/,
  key: /^[A-Za-z_][A-Za-z0-9_]*$/,
  imgId: /^(sha256:)?[a-f0-9]{12,64}$/,
};
const need = (ok, msg) => { if (!ok) throw httpErr(400, msg); };
const TYPES = ['Docker Hub', 'GitHub Container Registry', 'AWS Elastic Container Registry', 'Custom Private Registry'];
const FOLDERS = ['Client', 'Server', 'Root', 'Custom'];

// Optional bearer token (also accepted as ?token= so EventSource can use it)
app.use('/api', (req, res, next) => {
  const t = process.env.API_TOKEN;
  if (!t) return next();
  const got = Buffer.from(req.get('authorization') || 'Bearer ' + (req.query.token || ''));
  const want = Buffer.from('Bearer ' + t);
  got.length === want.length && crypto.timingSafeEqual(got, want) ? next() : res.status(401).json({ error: 'Unauthorized' });
});

// ---------- settings ----------
const DEF = () => ({
  frontendPort: process.env.CLIENT_PORT || '3000', backendPort: process.env.PORT || '5000', defaultBranch: 'main', defaultTag: 'latest',
  dockerPath: process.env.DOCKER_PATH || 'docker',
  workspace: process.env.WORKSPACE_DIR || '/var/lib/dockerbuild/workspaces',
});
const cfg = async () => {
  try {
    const [r] = await db.query('SELECT k,v FROM settings');
    return { ...DEF(), ...Object.fromEntries(r.map((x) => [x.k, x.v])) };
  } catch (e) { console.error('Settings unavailable, using defaults:', e.message); return DEF(); }
};
app.get('/api/config', h(async (_, res) => res.json(await cfg())));
app.put('/api/config', h(async (req, res) => {
  const b = req.body, out = {};
  for (const k of ['frontendPort', 'backendPort']) if (b[k] != null) { const n = +b[k]; need(Number.isInteger(n) && n > 0 && n < 65536, `${k} must be 1-65535`); out[k] = String(n); }
  const fe = out.frontendPort ?? (await cfg()).frontendPort, be = out.backendPort ?? (await cfg()).backendPort;
  need(fe !== be, 'Frontend and backend ports must differ');
  if (b.dockerPath != null) { need(b.dockerPath === 'docker' || path.isAbsolute(b.dockerPath), 'dockerPath must be "docker" or an absolute path'); out.dockerPath = b.dockerPath; }
  if (b.defaultBranch != null) { need(RE.branch.test(b.defaultBranch), 'Invalid default branch'); out.defaultBranch = b.defaultBranch; }
  if (b.defaultTag != null) { need(RE.tag.test(b.defaultTag), 'Invalid default tag'); out.defaultTag = b.defaultTag; }
  if (b.workspace != null) { need(path.isAbsolute(b.workspace), 'workspace must be an absolute path'); out.workspace = path.normalize(b.workspace); }
  for (const [k, v] of Object.entries(out)) await db.query('INSERT INTO settings (k,v) VALUES (?,?) ON DUPLICATE KEY UPDATE v=VALUES(v)', [k, v]);
  res.json(await cfg());
}));

app.get('/api/health', h(async (_, res) => {
  const c = await cfg();
  try { const r = await run(c.dockerPath, ['version', '--format', '{{.Server.Version}}'], { timeout: 8000 }); res.json({ docker: r.code === 0 ? 'connected' : 'error', version: r.out.trim() }); }
  catch { res.json({ docker: 'not found' }); }
}));

// ---------- jobs: live log streaming (SSE) ----------
const jobs = new Map();
const newJob = (key) => { const j = { lines: [], subs: new Set(), done: false, status: 'Running' }; jobs.set(key, j); return j; };
const emit = (j, line) => { j.lines.push(line); if (j.lines.length > 5000) j.lines.shift(); j.subs.forEach((r) => r.write(`data: ${JSON.stringify({ line })}\n\n`)); };
const finish = (key, j, status) => {
  j.done = true; j.status = status;
  j.subs.forEach((r) => { r.write(`event: end\ndata: ${JSON.stringify({ status })}\n\n`); r.end(); });
  j.subs.clear(); setTimeout(() => jobs.delete(key), 30 * 60e3);
};
const stream = (key, table) => h(async (req, res) => {
  const k = `${key}-${+req.params.id}`, j = jobs.get(k);
  res.set({ 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache', Connection: 'keep-alive' });
  if (!j) {
    const [[row]] = await db.query(`SELECT status,log FROM ${table} WHERE id=?`, [req.params.id]);
    if (!row) throw httpErr(404, 'Not found');
    (row.log || '').split('\n').forEach((line) => res.write(`data: ${JSON.stringify({ line })}\n\n`));
    return res.end(`event: end\ndata: ${JSON.stringify({ status: row.status })}\n\n`);
  }
  j.lines.forEach((line) => res.write(`data: ${JSON.stringify({ line })}\n\n`));
  if (j.done) return res.end(`event: end\ndata: ${JSON.stringify({ status: j.status })}\n\n`);
  j.subs.add(res); req.on('close', () => j.subs.delete(res));
});

// simple build queue
let active = 0; const queue = []; const MAX = +process.env.MAX_CONCURRENT_BUILDS || 1;
const pump = () => { while (active < MAX && queue.length) { active++; queue.shift()(); } };
const schedule = (fn) => { queue.push(() => fn().catch(() => {}).finally(() => { active--; pump(); })); pump(); };

// ---------- generated files (previews contain no secret values) ----------
function genFiles(b, ports) {
  const port = b.folder === 'Server' ? ports.backendPort : ports.frontendPort;
  const keys = (b.envKeys || []).filter((k) => RE.key.test(k));
  return {
    'Dockerfile': `# Generated – used only if the repository has no Dockerfile at the chosen path\nFROM node:20-alpine\nWORKDIR /app\nCOPY package*.json ./\nRUN npm ci\nCOPY . .\nRUN npm run build --if-present\nEXPOSE ${port}\nCMD ["npm","start"]\n`,
    '.env.example': keys.map((k) => `${k}=`).join('\n') + `\nFRONTEND_PORT=${ports.frontendPort}\nBACKEND_PORT=${ports.backendPort}\n`,
    'docker-compose.yaml': `services:\n  frontend:\n    image: ${b.image}:${b.tag}\n    ports:\n      - "${ports.frontendPort}:${ports.frontendPort}"\n  backend:\n    image: ${b.image}:${b.tag}\n    ports:\n      - "${ports.backendPort}:${ports.backendPort}"\n    env_file: .env\n`,
  };
}

function parseBuild(b) {
  need(RE.url.test(b.url || ''), 'Invalid Git URL');
  need(RE.branch.test(b.branch || ''), 'Invalid branch');
  need(FOLDERS.includes(b.folder), 'Invalid folder');
  need(RE.image.test(b.image || ''), 'Invalid image name');
  need(RE.tag.test(b.tag || ''), 'Invalid tag');
  need(typeof b.dockerfile === 'string' && b.dockerfile.length && !b.dockerfile.includes('\0'), 'Dockerfile path required');
  const args = (b.buildArgs || []).map((a) => { const i = String(a).indexOf('='); need(i > 0 && RE.key.test(a.slice(0, i)) && !/[\r\n]/.test(a), 'Build args must be KEY=value'); return a; });
  return { ...b, buildArgs: args, context: b.context || '.', repo: b.url.replace(/^.*[:/]([^/:]+\/[^/]+?)(\.git)?$/, '$1') };
}
const inside = async (root, rel) => {
  const p = path.resolve(root, rel);
  if (p !== root && !p.startsWith(root + path.sep)) throw httpErr(400, `Path escapes repository: ${rel}`);
  const [rp, rr] = await Promise.all([fs.realpath(p).catch(() => p), fs.realpath(root)]);
  if (rp !== rr && !rp.startsWith(rr + path.sep)) throw httpErr(400, `Path escapes repository: ${rel}`);
  return p;
};
const gitEnv = { GIT_TERMINAL_PROMPT: '0', GIT_SSH_COMMAND: 'ssh -o BatchMode=yes -o StrictHostKeyChecking=accept-new' };
const gitAuth = (token) => (token ? ['-c', 'http.extraHeader=Authorization: Basic ' + Buffer.from('x-access-token:' + token).toString('base64')] : []);

app.post('/api/git/test', h(async (req, res) => {
  const { url, branch, token } = req.body;
  need(RE.url.test(url || ''), 'Invalid Git URL'); need(RE.branch.test(branch || 'main'), 'Invalid branch');
  const secrets = [token, token && Buffer.from('x-access-token:' + token).toString('base64')];
  const r = await run('git', [...gitAuth(token), 'ls-remote', '--exit-code', '--heads', '--', url, branch || 'main'], { env: gitEnv, timeout: 30e3 });
  res.json({ ok: r.code === 0, message: r.code === 0 ? 'Repository and branch reachable' : redact(r.out.trim().slice(-300), secrets) });
}));

app.post('/api/preview/files', h(async (req, res) => {
  const b = req.body, ports = await cfg();
  need(RE.image.test(b.image || '') && RE.tag.test(b.tag || ''), 'Invalid image or tag');
  res.json(genFiles({ ...b, envKeys: Array.isArray(b.envKeys) ? b.envKeys : [] }, ports));
}));

// ---------- builds ----------
async function runBuild(id, b, token) {
  const c = await cfg(), key = `build-${id}`, j = jobs.get(key);
  const secrets = [token, token && Buffer.from('x-access-token:' + token).toString('base64')];
  const log = (l) => emit(j, redact(l, secrets));
  const dir = path.join(c.workspace, key), t0 = Date.now();
  let status = 'Failed';
  try {
    await db.query('UPDATE builds SET status="Running" WHERE id=?', [id]);
    await fs.mkdir(dir, { recursive: true, mode: 0o700 });
    const src = path.join(dir, 'src');
    log(`$ git clone --depth 1 --branch ${b.branch} ${b.url.replace(/\/\/[^@/]*@/, '//***@')}`);
    let r = await run('git', [...gitAuth(token), 'clone', '--depth', '1', '--branch', b.branch, '--', b.url, src], { env: gitEnv, onLine: log, timeout: 10 * 60e3 });
    if (r.code) throw new Error('git clone failed');
    let df = await inside(src, b.dockerfile);
    const ctx = await inside(src, b.context);
    if (!(await fs.stat(df).catch(() => null))) {
      log(`! ${b.dockerfile} not found in repository, using generated Dockerfile`);
      df = path.join(dir, 'Dockerfile.generated');
      await fs.writeFile(df, genFiles(b, c)['Dockerfile']);
    }
    const args = ['build', '-f', df, '-t', `${b.image}:${b.tag}`, ...b.buildArgs.flatMap((a) => ['--build-arg', a]), '--progress=plain', ctx];
    log(`$ docker ${args.slice(0, 4).join(' ')} …`);
    r = await run(c.dockerPath, args, { onLine: log, cwd: ctx });
    if (r.code) throw new Error(`docker build exited with code ${r.code}`);
    status = 'Success'; log(`Successfully built ${b.image}:${b.tag}. The image has NOT been pushed.`);
  } catch (e) { log(`ERROR: ${e.message}`); }
  finally {
    if (process.env.KEEP_WORKSPACE !== 'true') await fs.rm(dir, { recursive: true, force: true }).catch(() => {});
    await db.query('UPDATE builds SET status=?, duration_s=?, log=? WHERE id=?', [status, Math.round((Date.now() - t0) / 1000), j.lines.join('\n'), id]);
    finish(key, j, status);
  }
}

app.post('/api/builds', h(async (req, res) => {
  const b = parseBuild(req.body), ports = await cfg();
  const files = genFiles({ ...b, envKeys: b.envKeys }, ports);
  const [r] = await db.query('INSERT INTO builds (repo,url,branch,folder,dockerfile,context_dir,image,tag,files_json) VALUES (?,?,?,?,?,?,?,?,?)',
    [b.repo, b.url, b.branch, b.folder, b.dockerfile, b.context, b.image, b.tag, JSON.stringify(files)]);
  newJob(`build-${r.insertId}`);
  schedule(() => runBuild(r.insertId, b, b.token));   // token lives in memory only, never stored
  res.status(202).json({ id: r.insertId, status: 'Queued' });
}));
app.get('/api/builds', h(async (req, res) => {
  const w = [], p = [], { status, repo, date, q } = req.query;
  if (status) { w.push('status=?'); p.push(status); }
  if (repo) { w.push('repo=?'); p.push(repo); }
  if (date) { w.push('DATE(created_at)=?'); p.push(date); }
  if (q) { w.push('(image LIKE ? OR id=?)'); p.push(`%${q}%`, +q || 0); }
  const [rows] = await db.query(`SELECT id,repo,branch,folder,dockerfile,image,tag,status,duration_s,created_at FROM builds ${w.length ? 'WHERE ' + w.join(' AND ') : ''} ORDER BY id DESC LIMIT 200`, p);
  res.json(rows);
}));
app.get('/api/builds/:id', h(async (req, res) => {
  const [[b]] = await db.query('SELECT * FROM builds WHERE id=?', [req.params.id]);
  b ? res.json(b) : res.status(404).json({ error: 'Not found' });
}));
app.get('/api/builds/:id/logs', stream('build', 'builds'));
app.get('/api/dashboard', h(async (_, res) => {
  const [[s]] = await db.query('SELECT COUNT(*) total, SUM(status="Success") success, SUM(status="Failed") failed, SUM(status="Running") running FROM builds');
  const [recent] = await db.query('SELECT id,repo,branch,image,tag,status,created_at FROM builds ORDER BY id DESC LIMIT 8');
  const [repos] = await db.query('SELECT repo, MAX(created_at) last FROM builds GROUP BY repo ORDER BY last DESC LIMIT 5');
  res.json({ ...s, recent, repos });
}));

// ---------- local images ----------
app.get('/api/images', h(async (_, res) => {
  const c = await cfg();
  const r = await run(c.dockerPath, ['images', '--format', '{{json .}}'], { timeout: 20e3 });
  res.json(r.out.split('\n').filter(Boolean).map((l) => JSON.parse(l)).map((i) => ({ repository: i.Repository, tag: i.Tag, id: i.ID, size: i.Size, created: i.CreatedAt })));
}));
app.delete('/api/images/:id', h(async (req, res) => {
  need(RE.imgId.test(req.params.id), 'Invalid image id');
  const c = await cfg(); const r = await run(c.dockerPath, ['rmi', req.params.id], { timeout: 60e3 });
  r.code ? res.status(409).json({ error: r.out.trim().slice(-300) }) : res.json({ ok: true });
}));

// ---------- credentials ----------
const pub = (c) => ({ id: c.id, name: c.name, type: c.type, url: c.url, username: c.username, secret: '••••••••••••', isDefault: !!c.is_default });
const credBody = (b, partial) => {
  need(b.name && b.name.length <= 120, 'Name required'); need(TYPES.includes(b.type), 'Invalid registry type');
  need(/^[\w.-]+(:\d+)?(\/[\w.-]+)*$/.test(b.url || ''), 'Invalid registry URL'); need(b.username, 'Username required');
  if (!partial) need(b.secret, 'Access token / password required');
};
app.get('/api/credentials', h(async (_, res) => { const [r] = await db.query('SELECT * FROM credentials ORDER BY id'); res.json(r.map(pub)); }));
app.post('/api/credentials', h(async (req, res) => {
  const b = req.body; credBody(b);
  const [[{ n }]] = await db.query('SELECT COUNT(*) n FROM credentials');
  const [r] = await db.query('INSERT INTO credentials (name,type,url,username,secret_enc,is_default) VALUES (?,?,?,?,?,?)', [b.name, b.type, b.url, b.username, encrypt(b.secret), n === 0]);
  res.status(201).json({ id: r.insertId });
}));
app.put('/api/credentials/:id', h(async (req, res) => {
  const b = req.body; credBody(b, true);
  await db.query('UPDATE credentials SET name=?,type=?,url=?,username=?' + (b.secret ? ',secret_enc=?' : '') + ' WHERE id=?', [b.name, b.type, b.url, b.username, ...(b.secret ? [encrypt(b.secret)] : []), req.params.id]);
  res.json({ ok: true });
}));
app.delete('/api/credentials/:id', h(async (req, res) => { await db.query('DELETE FROM credentials WHERE id=?', [req.params.id]); res.json({ ok: true }); }));
app.put('/api/credentials/:id/default', h(async (req, res) => {
  await db.query('UPDATE credentials SET is_default = (id=?)', [req.params.id]); res.json({ ok: true });
}));

// docker login inside a throwaway config dir so host credentials are never touched
async function withLogin(credId, fn) {
  const [[c]] = await db.query('SELECT * FROM credentials WHERE id=?', [credId]);
  if (!c) throw httpErr(404, 'Credential not found');
  const secret = decrypt(c.secret_enc), cfgDir = await fs.mkdtemp(path.join(os.tmpdir(), 'dbm-'));
  const d = (await cfg()).dockerPath;
  try {
    const r = await run(d, ['--config', cfgDir, 'login', c.url, '-u', c.username, '--password-stdin'], { input: secret, timeout: 60e3 });
    return await fn({ c, secret, cfgDir, dockerPath: d, login: r });
  } finally { await fs.rm(cfgDir, { recursive: true, force: true }).catch(() => {}); }
}
app.post('/api/credentials/:id/test', h(async (req, res) => {
  await withLogin(req.params.id, async ({ login, secret }) => res.json({ ok: login.code === 0, message: redact(login.out.trim().slice(-300), [secret]) }));
}));

// ---------- push (manual only) ----------
app.post('/api/push', h(async (req, res) => {
  const { image, tag, credentialId } = req.body;
  need(RE.image.test(image || '') && RE.tag.test(tag || ''), 'Invalid image or tag');
  const [[c]] = await db.query('SELECT * FROM credentials WHERE id=?', [credentialId]);
  need(c, 'Select a saved credential');
  const hub = c.type === 'Docker Hub' || c.type === 'GitHub Container Registry';
  const host = c.type === 'Docker Hub' ? 'docker.io' : c.url;
  const ref = `${host}/${hub ? c.username.toLowerCase() + '/' : ''}${image}:${tag}`;
  const d = (await cfg()).dockerPath;
  const chk = await run(d, ['image', 'inspect', `${image}:${tag}`], { timeout: 15e3 });
  need(chk.code === 0, 'Image not found locally. Build it first.');
  const [r] = await db.query('INSERT INTO pushes (image_ref,credential_id) VALUES (?,?)', [ref, c.id]);
  const key = `push-${r.insertId}`, j = newJob(key);
  res.status(202).json({ id: r.insertId, ref });
  (async () => {
    let status = 'Failed';
    try {
      await withLogin(c.id, async ({ secret, cfgDir, dockerPath, login }) => {
        const log = (l) => emit(j, redact(l, [secret]));
        log(`$ docker login ${c.url} (as ${c.username})`); login.out.split('\n').filter(Boolean).forEach(log);
        if (login.code) throw new Error('Registry login failed');
        log(`$ docker tag ${image}:${tag} ${ref}`);
        if ((await run(dockerPath, ['tag', `${image}:${tag}`, ref], { onLine: log })).code) throw new Error('docker tag failed');
        log(`$ docker push ${ref}`);
        if ((await run(dockerPath, ['--config', cfgDir, 'push', ref], { onLine: log })).code) throw new Error('docker push failed');
        status = 'Success'; log(`Pushed ${ref}`);
      });
    } catch (e) { emit(j, `ERROR: ${redact(e.message, [])}`); }
    await db.query('UPDATE pushes SET status=?, log=? WHERE id=?', [status, j.lines.join('\n'), r.insertId]);
    finish(key, j, status);
  })();
}));
app.get('/api/push/:id/logs', stream('push', 'pushes'));

// ---------- serve the built frontend (single-port deployment) ----------
const dist = path.join(__dirname, '..', '..', 'client', 'dist');
if (require('fs').existsSync(dist)) {
  app.use(express.static(dist));
  app.get(/^\/(?!api\/).*/, (_, res) => res.sendFile(path.join(dist, 'index.html')));
}

// ---------- errors ----------
app.use((e, req, res, _next) => {
  if (!e.status) console.error(e);
  res.status(e.status || 500).json({ error: e.status ? e.message : 'Internal server error' });
});

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function migrateWithRetry() {
  for (let i = 1; ; i++) {
    try { return await migrate(); }
    catch (e) { if (i >= 60) throw e; console.log(`Waiting for MySQL (${i}/60): ${e.message}`); await sleep(3000); }
  }
}

// Listen first so the port always answers (/api/health works before the DB is ready); prepare the DB in the background.
const port = +process.env.PORT || 5000, host = process.env.HOST || '127.0.0.1';
app.listen(port, host, () => console.log(`DockerBuild Manager listening on http://${host}:${port}`));

migrateWithRetry().then(async () => {
  // Builds interrupted by a restart cannot resume; mark them failed.
  await db.query('UPDATE builds SET status="Failed" WHERE status IN ("Queued","Running")');
  console.log('Ready');
}).catch((e) => { console.error('Startup failed:', e.message); process.exit(1); });
