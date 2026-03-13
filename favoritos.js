const express = require('express');
const router = express.Router();
const { getConnection, sql } = require('../db');
const authMiddleware = require('../middleware/authMiddleware');

// POST /api/favoritos/toggle/:produtoId
router.post('/toggle/:produtoId', authMiddleware, async (req, res) => {
    const usuarioId = req.user.id;
    const produtoId = parseInt(req.params.produtoId);
    try {
        const pool = await getConnection();
        const check = await pool.request()
            .input('uid', sql.Int, usuarioId)
            .input('pid', sql.Int, produtoId)
            .query('SELECT id FROM Favoritos WHERE id_usuario = @uid AND id_produto = @pid');

        if (check.recordset.length > 0) {
            await pool.request()
                .input('uid', sql.Int, usuarioId)
                .input('pid', sql.Int, produtoId)
                .query('DELETE FROM Favoritos WHERE id_usuario = @uid AND id_produto = @pid');
            res.json({ favorito: false, message: 'Removido dos favoritos.' });
        } else {
            await pool.request()
                .input('uid', sql.Int, usuarioId)
                .input('pid', sql.Int, produtoId)
                .query('INSERT INTO Favoritos (id_usuario, id_produto) VALUES (@uid, @pid)');
            res.json({ favorito: true, message: 'Adicionado aos favoritos!' });
        }
    } catch (err) {
        res.status(500).json({ error: 'Erro ao alterar favorito.' });
    }
});

// GET /api/favoritos — Listar meus favoritos
router.get('/', authMiddleware, async (req, res) => {
    try {
        const pool = await getConnection();
        const result = await pool.request()
            .input('uid', sql.Int, req.user.id)
            .query(`
                SELECT p.* FROM Produtos p
                INNER JOIN Favoritos f ON f.id_produto = p.id
                WHERE f.id_usuario = @uid AND p.disponivel = 1
                ORDER BY f.data_adicao DESC
            `);
        res.json(result.recordset);
    } catch (err) {
        res.status(500).json({ error: 'Erro ao buscar favoritos.' });
    }
});

// GET /api/favoritos/ids — Retorna apenas os IDs para verificar no front
router.get('/ids', authMiddleware, async (req, res) => {
    try {
        const pool = await getConnection();
        const result = await pool.request()
            .input('uid', sql.Int, req.user.id)
            .query('SELECT id_produto FROM Favoritos WHERE id_usuario = @uid');
        res.json(result.recordset.map(r => r.id_produto));
    } catch (err) {
        res.status(500).json({ error: 'Erro ao buscar favoritos.' });
    }
});

module.exports = router;
