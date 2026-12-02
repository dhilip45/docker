// Single source of configuration. Every setting comes from environment variables, with NO built-in defaults.
// If a required variable is missing or invalid the server prints every problem and exits before starting.
//
// Outside Docker, variables are also read from server/.env (dotenv never overrides real environment variables).
require('dotenv').config();

const problems = [];
const raw = (k) => (process.env[k] === undefined ? '' : String(process.env[k]).trim());
const str = (k) => { const v = raw(k); if (!v) problems.push(`${k} is required`); return v; };
const int = (k, min, max) => {
  const v = raw(k);
  if (!v) { problems.push(`${k} is required`); return 0; }
  if (!/^\d+$/.test(v) || +v < min || +v > max) { problems.push(`${k} must be a whole number from ${min} to ${max} (got "${v}")`); return 0; }
  return +v;
};
const bool = (k) => {
  const v = raw(k);
  if (!v) { problems.push(`${k} is required (true or false)`); return false; }
  if (/^(true|1|yes|on)$/i.test(v)) return true;
  if (/^(false|0|no|off)$/i.test(v)) return false;
  problems.push(`${k} must be true or false (got "${v}")`); return false;
};
const oneOf = (k, list) => { const v = str(k).toLowerCase(); if (v && !list.includes(v)) problems.push(`${k} must be one of: ${list.join(', ')} (got "${v}")`); return v; };

// ---- MySQL: either DB_URL, or the five discrete DB_* variables. DB_URL wins when both are set. ----
function database() {
  const url = raw('DB_URL');
  let d = null;
  if (url) {
    let u = null;
    try { u = new URL(url); } catch { problems.push('DB_URL is not a valid URL (expected mysql://user:password@host:3306/database)'); }
    if (u) {
      const database = decodeURIComponent(u.pathname.replace(/^\//, ''));
      if (!/^mysql2?:$/.test(u.protocol)) problems.push('DB_URL must start with mysql://');
      if (!u.hostname || !u.port || !u.username || !database) problems.push('DB_URL must contain user, host, port and database: mysql://user:password@host:3306/database');
      d = { host: u.hostname.replace(/^\[|\]$/g, ''), port: +u.port, user: decodeURIComponent(u.username), password: decodeURIComponent(u.password), database, source: 'DB_URL' };
    }
  } else {
    d = { host: str('DB_HOST'), port: int('DB_PORT', 1, 65535), user: str('DB_USER'), password: str('DB_PASSWORD'), database: str('DB_NAME'), source: 'DB_HOST/DB_PORT/DB_USER/DB_PASSWORD/DB_NAME' };
  }
  if (d) {
    d.ssl = raw('DB_SSL') ? bool('DB_SSL') : false;                                   // optional: TLS to MySQL
    d.connectionLimit = raw('DB_CONNECTION_LIMIT') ? int('DB_CONNECTION_LIMIT', 1, 500) : null; // optional: pool size
  }
  return d;
}

const enableMysql = bool('ENABLE_MYSQL');
const cfg = {
  // server
  port: int('PORT', 1, 65535),
  host: str('HOST'),
  clientPort: int('CLIENT_PORT', 1, 65535),
  corsOrigin: str('CORS_ORIGIN'),                    // "*" or a comma-separated list of origins
  logLevel: oneOf('LOG_LEVEL', ['debug', 'info', 'warn', 'error']),
  apiToken: raw('API_TOKEN'),                        // optional: empty means no login
  // security
  credentialKey: str('CREDENTIAL_KEY'),
  // builds
  dockerPath: str('DOCKER_PATH'),
  workspaceDir: str('WORKSPACE_DIR'),
  maxConcurrentBuilds: int('MAX_CONCURRENT_BUILDS', 1, 32),
  keepWorkspace: bool('KEEP_WORKSPACE'),
  allowPreCommands: bool('ALLOW_PRE_COMMANDS'),
  defaultBranch: str('DEFAULT_BRANCH'),
  defaultTag: str('DEFAULT_TAG'),
  // storage
  enableMysql,
  db: enableMysql ? database() : null,
};
if (cfg.credentialKey && !/^[0-9a-f]{64}$/i.test(cfg.credentialKey)) problems.push('CREDENTIAL_KEY must be exactly 64 hex characters (generate one: openssl rand -hex 32)');

if (problems.length) {
  process.stderr.write('\nConfiguration error: the server cannot start. Fix these environment variables (there are no built-in defaults):\n'
    + problems.map((p) => `  - ${p}`).join('\n') + '\nSet them in .env (see .env.example) or server/.env (see server/.env.example).\n\n');
  process.exit(1);
}
module.exports = Object.freeze(cfg);
