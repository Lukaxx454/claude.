const express = require('express');
const cors = require('cors');
const path = require('path');
require('dotenv').config();
const { getConnection } = require('./db');

const app = express();

// Middlewares
app.use(cors());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Servir arquivos estáticos (o index.html fica em /public)
app.use(express.static(path.join(__dirname, 'public')));

// Rotas da API
app.use('/api/auth',      require('./routes/auth'));
app.use('/api/produtos',  require('./routes/produtos'));
app.use('/api/locacoes',  require('./routes/locacoes'));
app.use('/api/usuarios',  require('./routes/usuarios'));
app.use('/api/favoritos', require('./routes/favoritos'));

// Teste de conexão
app.get('/api/ping', async (req, res) => {
    try {
        await getConnection();
        res.json({ status: 'ok', message: '✅ API Soulfore funcionando! Banco conectado.' });
    } catch (err) {
        res.status(500).json({ status: 'erro', message: '❌ Falha na conexão com o banco.', detalhe: err.message });
    }
});

// Qualquer rota não encontrada retorna o index.html (SPA)
app.get('*', (req, res) => {
    res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
    console.log('');
    console.log('╔══════════════════════════════════════╗');
    console.log('║   🌸  SOULFORE - Solution for Events  ║');
    console.log('╠══════════════════════════════════════╣');
    console.log(`║   Servidor rodando em: porta ${PORT}      ║`);
    console.log('║   Abra: http://localhost:3000         ║');
    console.log('╚══════════════════════════════════════╝');
    console.log('');
});
