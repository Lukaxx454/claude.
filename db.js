const sql = require('mssql');
require('dotenv').config();

const config = {
    server: process.env.DB_SERVER || 'sqlexpress',
    database: process.env.DB_DATABASE || 'SoulforeDB',
    user: process.env.DB_USER || 'aluno',
    password: process.env.DB_PASSWORD || 'aluno',
    options: {
        encrypt: false,
        enableArithAbort: true,
        trustServerCertificate: true,
        instanceName: process.env.DB_SERVER === 'sqlexpress' ? 'SQLEXPRESS' : undefined
    },
    pool: {
        max: 10,
        min: 0,
        idleTimeoutMillis: 30000
    }
};

let pool = null;

async function getConnection() {
    try {
        if (pool && pool.connected) {
            return pool;
        }
        pool = await sql.connect(config);
        console.log('✅ Conectado ao SQL Server - SoulforeDB');
        return pool;
    } catch (err) {
        console.error('❌ Erro ao conectar ao banco:', err.message);
        throw err;
    }
}

module.exports = { getConnection, sql };
