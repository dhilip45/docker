// mysql2 connection options built from env.db (DB_URL or DB_HOST/DB_PORT/DB_USER/DB_PASSWORD/DB_NAME).
const env = require('./env');

// database: false connects without selecting a database (used once to create it).
function options({ database = true, multipleStatements = false } = {}) {
  const d = env.db;
  if (!d) throw new Error('MySQL is disabled (ENABLE_MYSQL=false)');
  return {
    host: d.host, port: d.port, user: d.user, password: d.password,
    ...(database ? { database: d.database } : {}),
    ...(multipleStatements ? { multipleStatements: true } : {}),
    ...(d.ssl ? { ssl: { rejectUnauthorized: true } } : {}),
    ...(d.connectionLimit ? { connectionLimit: d.connectionLimit } : {}),
    // MySQL 8.4 uses caching_sha2_password
    allowPublicKeyRetrieval: true,
  };
}
const describe = () => `${env.db.host}:${env.db.port}/${env.db.database} (from ${env.db.source})`;
module.exports = { options, describe };
