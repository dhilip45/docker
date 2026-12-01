const { spawn } = require('child_process');
const crypto = require('crypto');
const mysql = require('mysql2/promise');

const db = mysql.createPool({
  host: process.env.DB_HOST || '127.0.0.1',
  port: +process.env.DB_PORT || 3306,
  // MySQL 8.4 uses caching_sha2_password; DB traffic stays on the private Docker network
  allowPublicKeyRetrieval: true,
  user: process.env.DB_USER,
  password: process.env.DB_PASSWORD,
  database: process.env.DB_NAME || 'dockerbuild',
  waitForConnections: true,
  connectionLimit: 10,
});

// ---- Credential encryption (AES-256-GCM) ----
const key = () => {
  const k = process.env.CREDENTIAL_KEY || '';
  if (!/^[0-9a-f]{64}$/i.test(k)) throw new Error('CREDENTIAL_KEY must be 64 hex characters');
  return Buffer.from(k, 'hex');
};
const encrypt = (text) => {
  const iv = crypto.randomBytes(12);
  const c = crypto.createCipheriv('aes-256-gcm', key(), iv);
  const ct = Buffer.concat([c.update(text, 'utf8'), c.final()]);
  return [iv, c.getAuthTag(), ct].map((b) => b.toString('base64')).join('.');
};
const decrypt = (blob) => {
  const [iv, tag, ct] = blob.split('.').map((s) => Buffer.from(s, 'base64'));
  const d = crypto.createDecipheriv('aes-256-gcm', key(), iv);
  d.setAuthTag(tag);
  return Buffer.concat([d.update(ct), d.final()]).toString('utf8');
};

// ---- Run a command without a shell; stream lines to onLine ----
// clean: true runs with ONLY the given env (so user commands never see DB passwords or keys)
function run(cmd, args, { cwd, env, clean, input, onLine, timeout = 3600e3 } = {}) {
  return new Promise((resolve, reject) => {
    const p = spawn(cmd, args, { cwd, env: clean ? { ...env } : { ...process.env, ...env }, stdio: ['pipe', 'pipe', 'pipe'] });
    let out = '';
    const t = setTimeout(() => p.kill('SIGKILL'), timeout);
    const sink = () => {
      let buf = '';
      const emit = (l) => { out += l + '\n'; onLine && onLine(l); };
      const feed = (d) => { const ls = (buf + d).split(/\r?\n/); buf = ls.pop(); ls.forEach(emit); };
      feed.flush = () => { if (buf) emit(buf); buf = ''; };
      return feed;
    };
    const so = sink(), se = sink();
    p.stdout.on('data', so);
    p.stderr.on('data', se);
    p.on('error', (e) => { clearTimeout(t); reject(e); });
    p.on('close', (code) => { clearTimeout(t); so.flush(); se.flush(); resolve({ code, out }); });
    p.stdin.end(input == null ? undefined : input);
  });
}

const redact = (line, secrets) => secrets.reduce((s, x) => (x ? s.split(x).join('***') : s), line);

module.exports = { db, encrypt, decrypt, run, redact };
