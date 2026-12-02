// Storage feature flag.
//   ENABLE_MYSQL=true             -> everything is saved in MySQL
//   ENABLE_MYSQL=false            -> everything is kept in server memory for the session (lost on restart)
const { NOW } = require('./common');

const env = require('../env');
const enabled = env.enableMysql;

const store = enabled ? require('./mysql')() : require('./memory')();
module.exports = Object.assign(store, { enabled, NOW });
