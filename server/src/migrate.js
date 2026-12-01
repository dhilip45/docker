const fs = require('fs');
const path = require('path');
const mysql = require('mysql2/promise');

// Applies schema.sql on startup (idempotent: every statement uses IF NOT EXISTS).
module.exports = async function migrate() {
  const base = {
    host: process.env.DB_HOST || '127.0.0.1',
    port: +process.env.DB_PORT || 3306,
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
    multipleStatements: true,
    allowPublicKeyRetrieval: true,
  };
  const name = process.env.DB_NAME || 'dockerbuild';
  const sql = fs.readFileSync(path.join(__dirname, '..', 'schema.sql'), 'utf8')
    .replace(/^\s*CREATE DATABASE[^;]*;/im, '').replace(/^\s*USE [^;]*;/im, '');

  let conn;
  try {
    conn = await mysql.createConnection({ ...base, database: name });
  } catch (e) {
    if (e.code !== 'ER_BAD_DB_ERROR') throw new Error(`Cannot connect to MySQL: ${e.message}`);
    const root = await mysql.createConnection(base);
    await root.query(`CREATE DATABASE IF NOT EXISTS \`${name.replace(/`/g, '')}\` CHARACTER SET utf8mb4`);
    await root.end();
    conn = await mysql.createConnection({ ...base, database: name });
  }
  await conn.query(sql);
  await conn.end();
  console.log(`Database "${name}" is ready`);
};
