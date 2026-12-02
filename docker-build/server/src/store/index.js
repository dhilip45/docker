// Storage feature flag.
//   ENABLE_MYSQL=true  (default)  -> everything is saved in MySQL
//   ENABLE_MYSQL=false            -> everything is kept in server memory for the session (lost on restart)
const { NOW } = require('./common');

const flag = (v, fallback) => (v == null || String(v).trim() === '' ? fallback : !/^(0|false|off|no|disabled?)$/i.test(String(v).trim()));
const enabled = flag(process.env.ENABLE_MYSQL, true);

const store = enabled ? require('./mysql')() : require('./memory')();
module.exports = Object.assign(store, { enabled, NOW });
