// CD connections: encrypted storage, validation, SSH host-key verification and real connection tests.
//
// Docker SSH contexts (`docker context create --docker host=ssh://...`) only work with key-based auth
// through ssh-agent / key files. They do NOT support passwords. The test below uses its own SSH client
// (ssh2), so password connections are tested and stored for DockerBuild Manager's own SSH workflow,
// not for Docker contexts.
const crypto = require('crypto');
const net = require('net');
const { Client, utils } = require('ssh2');

const MAX_KEY = 64 * 1024;
const TEST_TIMEOUT_MS = 15e3;
const TOKEN_TTL_MS = 10 * 60e3;

// ---------- validation ----------
const HOSTNAME = /^(?=.{1,253}$)([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?)(\.[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?)*$/i;
const USER = /^[A-Za-z0-9_][A-Za-z0-9_.@-]{0,63}$/;
function validHost(h) {
  if (typeof h !== 'string') return false;
  if (net.isIPv6(h)) return true;
  if (/^[\d.]+$/.test(h)) return net.isIPv4(h);   // all-numeric: must be a real IPv4 address (rejects 999.1.1.1)
  return HOSTNAME.test(h);
}
const validPort = (p) => Number.isInteger(p) && p >= 1 && p <= 65535;

// ---------- host keys ----------
const fingerprint = (key) => 'SHA256:' + crypto.createHash('sha256').update(key).digest('base64').replace(/=+$/, '');
const keyType = (key) => { try { return key.toString('ascii', 4, 4 + key.readUInt32BE(0)); } catch { return 'unknown'; } };

// ---------- the actual SSH test (pure: no DB access) ----------
// known: fingerprint already trusted for this host:port (or null); trust: fingerprint the user just confirmed (or null)
function sshTest({ host, port, username, authType, secret, passphrase }, known, trust) {
  return new Promise((resolve) => {
    const c = new Client();
    let done = false, hostKey = null, verdict = null;
    const fin = (r) => {
      if (done) return; done = true; clearTimeout(timer);
      try { c.end(); } catch { /* already closed */ }
      resolve({ ...r, hostKey });
    };
    const timer = setTimeout(() => fin({ state: 'timeout', message: `Connection timed out after ${TEST_TIMEOUT_MS / 1000}s. The host did not complete the SSH handshake.` }), TEST_TIMEOUT_MS);

    c.on('ready', () => {
      const trusted = !known;   // verdict was 'accept-new' because the user confirmed it
      c.exec('docker version --format "{{.Server.Version}}"', (err, stream) => {
        if (err) return fin({ state: 'ok', message: 'Connection successful.', newlyTrusted: trusted });
        let out = '', errOut = '';
        const t = setTimeout(() => { try { stream.close(); } catch { /* ignore */ } }, 8000);
        stream.on('data', (d) => { out += d; }).stderr.on('data', (d) => { errOut += d; });
        stream.on('close', (code) => {
          clearTimeout(t);
          const v = out.trim();
          const docker = code === 0 && v ? { dockerVersion: v } : { dockerNote: 'Docker was not reachable for this user on the server (not installed, not running, or no permission).' };
          fin({ state: 'ok', message: code === 0 && v ? `Connection successful. Docker ${v} is available on the server.` : 'Connection successful. SSH works, but Docker was not detected.', newlyTrusted: trusted, ...docker });
        });
      });
    });

    c.on('error', (e) => {
      if (verdict === 'unverified') return fin({ state: 'hostkey_unverified', message: 'This server\'s host key is not trusted yet. Compare the fingerprint below with the one on your server, then choose Trust and continue.' });
      if (verdict === 'changed') return fin({ state: 'hostkey_changed', message: 'Host key verification failed: the server\'s host key does not match the trusted key. This can mean the server was reinstalled, or that someone is intercepting the connection. The connection was not made.' });
      if (e.level === 'client-authentication') return fin({ state: 'auth_failed', message: authType === 'key' ? 'Authentication failed: the server rejected this username or private key.' : 'Authentication failed: the server rejected this username or password.' });
      if (e.level === 'client-timeout' || /timed out/i.test(e.message) || e.code === 'ETIMEDOUT') return fin({ state: 'timeout', message: 'Connection timed out. The host did not answer; check the address, port and firewall.' });
      switch (e.code) {
        case 'ENOTFOUND': case 'EAI_AGAIN': return fin({ state: 'unreachable', message: `Host unreachable: "${host}" could not be resolved.` });
        case 'ECONNREFUSED': return fin({ state: 'unreachable', message: `Host unreachable: connection refused on port ${port}. Is SSH running there?` });
        case 'EHOSTUNREACH': case 'ENETUNREACH': return fin({ state: 'unreachable', message: 'Host unreachable: there is no route to this host.' });
        case 'ECONNRESET': return fin({ state: 'unreachable', message: 'The server closed the connection during the handshake. Check that this port runs an SSH server.' });
        default: break;
      }
      if (/passphrase|privateKey|private key/i.test(e.message)) return fin({ state: 'invalid_key', message: 'The private key could not be used. Check the key and its passphrase.' });
      fin({ state: 'error', message: `SSH error: ${String(e.message).slice(0, 200)}` });
    });

    try {
      c.connect({
        host, port, username, readyTimeout: 10e3, keepaliveInterval: 0,
        ...(authType === 'key' ? { privateKey: secret, passphrase: passphrase || undefined } : { password: secret, tryKeyboard: true }),
        hostVerifier: (key) => {
          hostKey = { type: keyType(key), fingerprint: fingerprint(key) };
          if (known) { if (known === hostKey.fingerprint) return true; verdict = 'changed'; return false; }
          if (trust && trust === hostKey.fingerprint) return true;
          verdict = 'unverified'; return false;
        },
      });
      if (authType === 'password') c.on('keyboard-interactive', (_n, _i, _l, prompts, finish) => finish(prompts.map(() => secret)));
    } catch (e) { fin({ state: 'invalid_key', message: 'The private key could not be used. Check the key and its passphrase.' }); }
  });
}

const STATUS = { ok: 'Connected', auth_failed: 'Authentication Failed' };   // everything else = Disconnected
const statusOf = (state) => STATUS[state] || 'Disconnected';

module.exports = function registerConnections(app, { db, encrypt, decrypt, h, need, httpErr }) {
  // ----- one-time tokens: the server only saves a connection whose exact settings just passed a real test -----
  const tokens = new Map();
  const sig = (o) => crypto.createHash('sha256').update(JSON.stringify([o.host.toLowerCase(), o.port, o.username, o.authType,
    crypto.createHash('sha256').update(o.secret).digest('hex'), crypto.createHash('sha256').update(o.passphrase || '').digest('hex')])).digest('hex');
  const issue = (o) => { const t = crypto.randomBytes(24).toString('hex'); tokens.set(t, { s: sig(o), exp: Date.now() + TOKEN_TTL_MS }); return t; };
  const redeem = (t, o) => {
    const e = tokens.get(t); tokens.delete(t);
    return !!e && e.exp > Date.now() && e.s === sig(o);
  };
  setInterval(() => { const n = Date.now(); for (const [k, v] of tokens) if (v.exp < n) tokens.delete(k); }, 60e3).unref();

  // simple limiter so the endpoint cannot be used to port-scan quickly: 20 tests per minute
  const hits = [];
  const limit = () => { const n = Date.now(); while (hits.length && hits[0] < n - 60e3) hits.shift(); need(hits.length < 20, 'Too many connection tests. Wait a minute and try again.'); hits.push(n); };

  // ----- shape returned to the frontend: never includes secrets -----
  const pub = (r, hk) => ({
    id: r.id, name: r.name, host: r.host, port: r.port, username: r.username, authType: r.auth_type,
    keyFilename: r.key_filename || null, hasPassphrase: !!r.passphrase_enc,
    status: r.status, statusDetail: r.status_detail || null, lastTested: r.last_tested, createdAt: r.created_at,
    hostKey: hk || null,
  });
  const hostKeyOf = async (host, port) => { const [[k]] = await db.query('SELECT key_type,fingerprint,trusted_at FROM known_hosts WHERE host=? AND port=?', [host.toLowerCase(), port]); return k ? { type: k.key_type, fingerprint: k.fingerprint, trustedAt: k.trusted_at } : null; };

  // ----- input checks -----
  function checkTarget(b) {
    need(typeof b.host === 'string' && validHost(b.host.trim()), 'Enter a valid IPv4/IPv6 address or hostname.');
    const port = b.port === '' || b.port == null ? 22 : Number(b.port);
    need(validPort(port), 'SSH port must be a whole number from 1 to 65535.');
    need(typeof b.username === 'string' && USER.test(b.username.trim()), 'Username may use letters, numbers and . _ @ - only (max 64).');
    need(['key', 'password'].includes(b.authType), 'Choose an authentication type.');
    return { host: b.host.trim(), port, username: b.username.trim(), authType: b.authType };
  }
  function checkSecret(authType, secret, passphrase) {
    need(typeof secret === 'string' && secret.length > 0, authType === 'key' ? 'Upload a private key.' : 'Password / access token is required.');
    if (authType === 'password') { need(secret.length <= 1024, 'Password is too long.'); return { secret, passphrase: null }; }
    need(secret.length <= MAX_KEY, 'Private key is too large (max 64 KB).');
    need(!/BEGIN (PUBLIC KEY|CERTIFICATE)|^ssh-(rsa|ed25519)|^ecdsa-/m.test(secret), 'This looks like a public key. Upload the private key.');
    need(/-----BEGIN [A-Z0-9 ]*PRIVATE KEY-----/.test(secret), 'Not a recognised private key. Expected a PEM or OpenSSH file starting with -----BEGIN … PRIVATE KEY-----.');
    const key = secret.replace(/\r\n/g, '\n').trim() + '\n';
    const parsed = utils.parseKey(key, passphrase || undefined);
    if (parsed instanceof Error) {
      const m = parsed.message;
      need(false, /no passphrase|encrypted/i.test(m) && !passphrase ? 'This key is encrypted. Enter its passphrase.'
        : /passphrase|decrypt/i.test(m) ? 'Wrong passphrase for this private key.' : 'The private key could not be read. Check that the file is complete and not a public key.');
    }
    const k = Array.isArray(parsed) ? parsed[0] : parsed;
    need(k && k.isPrivateKey && k.isPrivateKey(), 'The file does not contain a private key.');
    return { secret: key, passphrase: passphrase || null };
  }
  const nameOk = (n) => { need(typeof n === 'string' && n.trim().length >= 1 && n.trim().length <= 120, 'Connection name is required (max 120 characters).'); return n.trim(); };

  // Resolve a request body to complete credentials, filling in stored secrets when editing and the secret was left blank.
  async function resolve(b, existing) {
    const t = checkTarget(b);
    let secret = b.secret, passphrase = b.passphrase;
    if (!secret && existing && existing.auth_type === t.authType) {
      secret = decrypt(existing.secret_enc);
      if (passphrase == null && existing.passphrase_enc) passphrase = decrypt(existing.passphrase_enc);
    }
    return { ...t, ...checkSecret(t.authType, secret, passphrase) };
  }
  const load = async (id) => { const [[r]] = await db.query('SELECT * FROM connections WHERE id=?', [+id]); if (!r) throw httpErr(404, 'Connection not found'); return r; };

  // Runs the test against the stored trusted key; records a newly confirmed key only after a successful login.
  async function runTest(o, trust) {
    limit();
    const k = await hostKeyOf(o.host, o.port);
    const r = await sshTest(o, k && k.fingerprint, trust);
    if (r.state === 'ok' && r.newlyTrusted && r.hostKey) {
      await db.query('INSERT INTO known_hosts (host,port,key_type,fingerprint) VALUES (?,?,?,?) ON DUPLICATE KEY UPDATE key_type=VALUES(key_type), fingerprint=VALUES(fingerprint)', [o.host.toLowerCase(), o.port, r.hostKey.type, r.hostKey.fingerprint]);
    }
    if (r.state === 'hostkey_changed' && k) r.trustedFingerprint = k.fingerprint;
    delete r.newlyTrusted;
    return r;
  }
  const record = (id, r) => db.query('UPDATE connections SET status=?, status_detail=?, last_tested=NOW() WHERE id=?', [statusOf(r.state), String(r.message).slice(0, 250), id]);

  // ---------- routes ----------
  app.get('/api/connections', h(async (_, res) => {
    const [rows] = await db.query('SELECT * FROM connections ORDER BY id DESC');
    const [hk] = await db.query('SELECT host,port,key_type,fingerprint,trusted_at FROM known_hosts');
    const m = new Map(hk.map((k) => [`${k.host}:${k.port}`, { type: k.key_type, fingerprint: k.fingerprint, trustedAt: k.trusted_at }]));
    res.json(rows.map((r) => pub(r, m.get(`${r.host.toLowerCase()}:${r.port}`))));
  }));

  // Test settings that are not saved yet (or an edit in progress). On success returns a one-time testToken.
  app.post('/api/connections/test', h(async (req, res) => {
    const b = req.body || {};
    const existing = b.id ? await load(b.id) : null;
    const o = await resolve(b, existing);
    need(!b.trustFingerprint || /^SHA256:[A-Za-z0-9+/]{43}$/.test(b.trustFingerprint), 'Invalid fingerprint.');
    const r = await runTest(o, b.trustFingerprint || null);
    if (existing) await record(existing.id, r);
    res.json({ ...r, ...(r.state === 'ok' ? { testToken: issue(o) } : {}) });
  }));

  app.post('/api/connections', h(async (req, res) => {
    const b = req.body || {}, name = nameOk(b.name), o = await resolve(b, null);
    need(typeof b.testToken === 'string' && redeem(b.testToken, o), 'Test this connection successfully before saving it. The test result expires after 10 minutes or when settings change.');
    const [[dup]] = await db.query('SELECT id FROM connections WHERE name=?', [name]);
    need(!dup, 'A connection with this name already exists.');
    const [r] = await db.query('INSERT INTO connections (name,host,port,username,auth_type,secret_enc,passphrase_enc,key_filename,status,status_detail,last_tested) VALUES (?,?,?,?,?,?,?,?,?,?,NOW())',
      [name, o.host, o.port, o.username, o.authType, encrypt(o.secret), o.passphrase ? encrypt(o.passphrase) : null,
        o.authType === 'key' ? String(b.keyFilename || 'private-key').replace(/[^\w. -]/g, '').slice(0, 255) : null, 'Connected', 'Connection successful.']);
    res.status(201).json(pub(await load(r.insertId), await hostKeyOf(o.host, o.port)));
  }));

  app.get('/api/connections/:id', h(async (req, res) => { const r = await load(req.params.id); res.json(pub(r, await hostKeyOf(r.host, r.port))); }));
  app.get('/api/connections/:id/status', h(async (req, res) => {
    let r = await load(req.params.id);
    if (req.query.refresh === '1') {
      const o = { host: r.host, port: r.port, username: r.username, authType: r.auth_type, secret: decrypt(r.secret_enc), passphrase: r.passphrase_enc ? decrypt(r.passphrase_enc) : null };
      const t = await runTest(o, null); await record(r.id, t); r = await load(r.id);
    }
    res.json({ id: r.id, status: r.status, statusDetail: r.status_detail, lastTested: r.last_tested });
  }));

  app.post('/api/connections/:id/test', h(async (req, res) => {
    const r = await load(req.params.id);
    const o = { host: r.host, port: r.port, username: r.username, authType: r.auth_type, secret: decrypt(r.secret_enc), passphrase: r.passphrase_enc ? decrypt(r.passphrase_enc) : null };
    need(!req.body?.trustFingerprint || /^SHA256:[A-Za-z0-9+/]{43}$/.test(req.body.trustFingerprint), 'Invalid fingerprint.');
    const t = await runTest(o, req.body?.trustFingerprint || null);
    await record(r.id, t);
    res.json(t);
  }));

  app.put('/api/connections/:id', h(async (req, res) => {
    const b = req.body || {}, cur = await load(req.params.id), name = nameOk(b.name);
    const o = await resolve({ ...b, host: b.host ?? cur.host, port: b.port ?? cur.port, username: b.username ?? cur.username, authType: b.authType ?? cur.auth_type }, cur);
    const changed = o.host.toLowerCase() !== cur.host.toLowerCase() || o.port !== cur.port || o.username !== cur.username || o.authType !== cur.auth_type
      || !!b.secret || (b.passphrase != null && o.authType === 'key');
    if (changed) need(typeof b.testToken === 'string' && redeem(b.testToken, o), 'These settings changed. Test the connection successfully before saving.');
    const [[dup]] = await db.query('SELECT id FROM connections WHERE name=? AND id<>?', [name, cur.id]);
    need(!dup, 'A connection with this name already exists.');
    await db.query('UPDATE connections SET name=?,host=?,port=?,username=?,auth_type=?,secret_enc=?,passphrase_enc=?,key_filename=?' + (changed ? ",status='Connected',status_detail='Connection successful.',last_tested=NOW()" : '') + ' WHERE id=?',
      [name, o.host, o.port, o.username, o.authType, encrypt(o.secret), o.passphrase ? encrypt(o.passphrase) : null,
        o.authType === 'key' ? (b.secret ? String(b.keyFilename || 'private-key').replace(/[^\w. -]/g, '').slice(0, 255) : cur.key_filename) : null, cur.id]);
    const r = await load(cur.id); res.json(pub(r, await hostKeyOf(r.host, r.port)));
  }));

  app.delete('/api/connections/:id', h(async (req, res) => { await load(req.params.id); await db.query('DELETE FROM connections WHERE id=?', [+req.params.id]); res.json({ ok: true }); }));

  // Explicit user action: forget the trusted host key (e.g. the server was legitimately reinstalled). Never automatic.
  app.delete('/api/connections/:id/host-key', h(async (req, res) => {
    const r = await load(req.params.id);
    await db.query('DELETE FROM known_hosts WHERE host=? AND port=?', [r.host.toLowerCase(), r.port]);
    await db.query("UPDATE connections SET status='Not Tested', status_detail='Host key removed. Test again to verify and trust the new key.' WHERE id=?", [r.id]);
    res.json({ ok: true });
  }));

  // ---------- data for the global dashboard (real counts only) ----------
  app.get('/api/cd/summary', h(async (_, res) => {
    const [[c]] = await db.query("SELECT COUNT(*) total, COALESCE(SUM(status='Connected'),0) connected, COALESCE(SUM(status IN ('Disconnected','Authentication Failed')),0) disconnected, COALESCE(SUM(status='Not Tested'),0) notTested FROM connections");
    const [[d]] = await db.query("SELECT COUNT(*) total, COALESCE(SUM(status='Success'),0) success, COALESCE(SUM(status='Failed'),0) failed FROM deployments");
    const [servers] = await db.query('SELECT id,name,host,port,status,status_detail,last_tested FROM connections ORDER BY id DESC LIMIT 8');
    const [recent] = await db.query('SELECT id,image_ref,status,created_at FROM deployments ORDER BY id DESC LIMIT 8');
    res.json({ connections: c, deployments: d, servers, recent });
  }));
  app.get('/api/activity', h(async (_, res) => {
    const [rows] = await db.query(`
      (SELECT 'build' kind, CONCAT('Build #', id, ' ', image, ':', tag) title, status, created_at ts FROM builds ORDER BY id DESC LIMIT 10)
      UNION ALL (SELECT 'push', CONCAT('Push ', image_ref), status, created_at FROM pushes ORDER BY id DESC LIMIT 10)
      UNION ALL (SELECT 'connection', CONCAT('Tested ', name), status, last_tested FROM connections WHERE last_tested IS NOT NULL ORDER BY last_tested DESC LIMIT 10)
      UNION ALL (SELECT 'deployment', CONCAT('Deployment ', image_ref), status, created_at FROM deployments ORDER BY id DESC LIMIT 10)
      ORDER BY ts DESC LIMIT 15`);
    res.json(rows);
  }));
};

module.exports.validHost = validHost;
module.exports.validPort = validPort;
module.exports.fingerprint = fingerprint;
