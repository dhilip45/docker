// MySQL storage: used when ENABLE_MYSQL=true. Schema is applied on startup (schema.sql).
const mysql = require('mysql2/promise');
const migrate = require('../migrate');
const { NOW } = require('./common');

module.exports = function mysqlStore() {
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
  const one = async (sql, p) => { const [[r]] = await db.query(sql, p); return r || null; };
  const all = async (sql, p) => (await db.query(sql, p))[0];
  // table and column names below are internal constants, never user input
  const upd = async (table, id, f) => {
    const ks = Object.keys(f); if (!ks.length) return;
    const sets = ks.map((k) => (f[k] === NOW ? `\`${k}\`=NOW()` : `\`${k}\`=?`)).join(',');
    await db.query(`UPDATE \`${table}\` SET ${sets} WHERE id=?`, [...ks.filter((k) => f[k] !== NOW).map((k) => f[k]), id]);
  };
  const ins = async (table, row) => {
    const ks = Object.keys(row);
    const [r] = await db.query(`INSERT INTO \`${table}\` (${ks.map((k) => `\`${k}\``).join(',')}) VALUES (${ks.map((k) => (row[k] === NOW ? 'NOW()' : '?')).join(',')})`, ks.filter((k) => row[k] !== NOW).map((k) => row[k]));
    return r.insertId;
  };

  return {
    mode: 'mysql',
    init: migrate,
    ping: async () => { await db.query('SELECT 1'); return true; },

    settings: {
      all: async () => Object.fromEntries((await all('SELECT k,v FROM settings')).map((x) => [x.k, x.v])),
      set: (k, v) => db.query('INSERT INTO settings (k,v) VALUES (?,?) ON DUPLICATE KEY UPDATE v=VALUES(v)', [k, v]),
    },

    creds: {
      list: () => all('SELECT * FROM credentials ORDER BY id'),
      get: (id) => one('SELECT * FROM credentials WHERE id=?', [id]),
      count: async () => (await one('SELECT COUNT(*) n FROM credentials')).n,
      add: (row) => ins('credentials', row),
      update: (id, f) => upd('credentials', id, f),
      remove: (id) => db.query('DELETE FROM credentials WHERE id=?', [id]),
      setDefault: (id) => db.query('UPDATE credentials SET is_default = (id=?)', [id]),
    },

    builds: {
      add: ({ files_json, ...row }) => ins('builds', { ...row, files_json: JSON.stringify(files_json) }),
      update: (id, f) => upd('builds', id, f),
      get: (id) => one('SELECT * FROM builds WHERE id=?', [id]),
      list: ({ status, repo, date, q } = {}) => {
        const w = [], p = [];
        if (status) { w.push('status=?'); p.push(status); }
        if (repo) { w.push('repo=?'); p.push(repo); }
        if (date) { w.push('DATE(created_at)=?'); p.push(date); }
        if (q) { w.push('(image LIKE ? OR id=?)'); p.push(`%${q}%`, +q || 0); }
        return all(`SELECT id,repo,branch,folder,dockerfile,image,tag,status,duration_s,created_at FROM builds ${w.length ? 'WHERE ' + w.join(' AND ') : ''} ORDER BY id DESC LIMIT 200`, p);
      },
      stats: () => one('SELECT COUNT(*) total, COALESCE(SUM(status="Success"),0) success, COALESCE(SUM(status="Failed"),0) failed, COALESCE(SUM(status="Running"),0) running FROM builds'),
      recent: (n) => all('SELECT id,repo,branch,image,tag,status,created_at FROM builds ORDER BY id DESC LIMIT ?', [n]),
      repos: (n) => all('SELECT repo, MAX(created_at) `last` FROM builds GROUP BY repo ORDER BY `last` DESC LIMIT ?', [n]),
      failInterrupted: () => db.query('UPDATE builds SET status="Failed" WHERE status IN ("Queued","Running")'),
    },

    pushes: {
      add: (row) => ins('pushes', row),
      update: (id, f) => upd('pushes', id, f),
      get: (id) => one('SELECT * FROM pushes WHERE id=?', [id]),
    },

    conns: {
      list: () => all('SELECT * FROM connections ORDER BY id DESC'),
      get: (id) => one('SELECT * FROM connections WHERE id=?', [+id]),
      byName: (name, exceptId = 0) => one('SELECT id FROM connections WHERE name=? AND id<>?', [name, +exceptId]),
      add: (row) => ins('connections', row),
      update: (id, f) => upd('connections', id, f),
      remove: (id) => db.query('DELETE FROM connections WHERE id=?', [+id]),
    },

    hosts: {
      get: (host, port) => one('SELECT host,port,key_type,fingerprint,trusted_at FROM known_hosts WHERE host=? AND port=?', [host, port]),
      all: () => all('SELECT host,port,key_type,fingerprint,trusted_at FROM known_hosts'),
      put: (host, port, type, fp) => db.query('INSERT INTO known_hosts (host,port,key_type,fingerprint) VALUES (?,?,?,?) ON DUPLICATE KEY UPDATE key_type=VALUES(key_type), fingerprint=VALUES(fingerprint)', [host, port, type, fp]),
      remove: (host, port) => db.query('DELETE FROM known_hosts WHERE host=? AND port=?', [host, port]),
    },

    cd: {
      summary: async () => ({
        connections: await one("SELECT COUNT(*) total, COALESCE(SUM(status='Connected'),0) connected, COALESCE(SUM(status IN ('Disconnected','Authentication Failed')),0) disconnected, COALESCE(SUM(status='Not Tested'),0) notTested FROM connections"),
        deployments: await one("SELECT COUNT(*) total, COALESCE(SUM(status='Success'),0) success, COALESCE(SUM(status='Failed'),0) failed FROM deployments"),
        servers: await all('SELECT id,name,host,port,status,status_detail,last_tested FROM connections ORDER BY id DESC LIMIT 8'),
        recent: await all('SELECT id,image_ref,status,created_at FROM deployments ORDER BY id DESC LIMIT 8'),
      }),
    },

    activity: () => all(`
      (SELECT 'build' kind, CONCAT('Build #', id, ' ', image, ':', tag) title, status, created_at ts FROM builds ORDER BY id DESC LIMIT 10)
      UNION ALL (SELECT 'push', CONCAT('Push ', image_ref), status, created_at FROM pushes ORDER BY id DESC LIMIT 10)
      UNION ALL (SELECT 'connection', CONCAT('Tested ', name), status, last_tested FROM connections WHERE last_tested IS NOT NULL ORDER BY last_tested DESC LIMIT 10)
      UNION ALL (SELECT 'deployment', CONCAT('Deployment ', image_ref), status, created_at FROM deployments ORDER BY id DESC LIMIT 10)
      ORDER BY ts DESC LIMIT 15`),

    logOf: (kind, id) => one(`SELECT status,log FROM ${kind === 'build' ? 'builds' : 'pushes'} WHERE id=?`, [id]),
  };
};
