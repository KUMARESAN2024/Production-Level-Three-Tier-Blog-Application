
const mysql = require('mysql2/promise');

const pool = mysql.createPool({
  host: process.env.DB_HOST || 'blogapp.cpukm8ci0ey5.ap-south-1.rds.amazonaws.com',
  port: Number(process.env.DB_PORT) || 3306,
  user: process.env.DB_USER || 'blogadmin',
  password: process.env.DB_PASSWORD || 'Admin!1234',
  database: process.env.DB_NAME || 'blogdb',

  waitForConnections: true,
  connectionLimit: 10,
  queueLimit: 0,
  namedPlaceholders: true,

  // MySQL 8 authentication compatibility
  allowPublicKeyRetrieval: true,
});

async function checkDbConnection() {
  const conn = await pool.getConnection();

  try {
    await conn.ping();
    return true;
  } finally {
    conn.release();
  }
}

module.exports = { pool, checkDbConnection };
