const express = require('express');
const router = express.Router();
const bcrypt = require('bcrypt');
const { getConnection, sql } = require('../db');
const authMiddleware = require('../middleware/authMiddleware');

// GET /api/usuarios/me
router.get('/me', authMiddleware, async (req, res) => {
    try {
        const pool = await getConnection();
        const result = await pool.request()
            .input('id', sql.Int, req.user.id)
            .query('SELECT id, nome, cpf, data_nascimento, telefone, email, tipo, foto_perfil, endereco, status_cadastro, data_cadastro FROM Usuarios WHERE id = @id');
        if (result.recordset.length === 0) return res.status(404).json({ error: 'Usuário não encontrado.' });
        res.json(result.recordset[0]);
    } catch (err) {
        res.status(500).json({ error: 'Erro ao buscar perfil.' });
    }
});

// PUT /api/usuarios/me — Atualizar perfil
router.put('/me', authMiddleware, async (req, res) => {
    const { nome, telefone, endereco, foto_perfil } = req.body;
    try {
        const pool = await getConnection();
        await pool.request()
            .input('id', sql.Int, req.user.id)
            .input('nome', sql.VarChar, nome)
            .input('telefone', sql.VarChar, telefone || null)
            .input('endereco', sql.VarChar, endereco || null)
            .input('foto_perfil', sql.VarChar, foto_perfil || null)
            .query('UPDATE Usuarios SET nome=@nome, telefone=@telefone, endereco=@endereco, foto_perfil=@foto_perfil WHERE id=@id');
        res.json({ message: 'Perfil atualizado!' });
    } catch (err) {
        res.status(500).json({ error: 'Erro ao atualizar perfil.' });
    }
});

// PUT /api/usuarios/me/senha — Alterar senha
router.put('/me/senha', authMiddleware, async (req, res) => {
    const { senha_atual, nova_senha } = req.body;
    if (!senha_atual || !nova_senha) return res.status(400).json({ error: 'Senha atual e nova senha são obrigatórias.' });
    try {
        const pool = await getConnection();
        const result = await pool.request()
            .input('id', sql.Int, req.user.id)
            .query('SELECT senha FROM Usuarios WHERE id = @id');
        const match = await bcrypt.compare(senha_atual, result.recordset[0].senha);
        if (!match) return res.status(401).json({ error: 'Senha atual incorreta.' });
        const hash = await bcrypt.hash(nova_senha, 10);
        await pool.request()
            .input('id', sql.Int, req.user.id)
            .input('senha', sql.VarChar, hash)
            .query('UPDATE Usuarios SET senha = @senha WHERE id = @id');
        res.json({ message: 'Senha alterada com sucesso!' });
    } catch (err) {
        res.status(500).json({ error: 'Erro ao alterar senha.' });
    }
});

// GET /api/usuarios — Listar todos (admin)
router.get('/', authMiddleware, async (req, res) => {
    if (req.user.tipo !== 'admin') return res.status(403).json({ error: 'Acesso negado.' });
    try {
        const pool = await getConnection();
        const result = await pool.request()
            .query('SELECT id, nome, cpf, telefone, email, tipo, status_cadastro, data_cadastro FROM Usuarios ORDER BY data_cadastro DESC');
        res.json(result.recordset);
    } catch (err) {
        res.status(500).json({ error: 'Erro ao buscar usuários.' });
    }
});

// PUT /api/usuarios/:id/bloquear — Admin bloqueia/desbloqueia (RN10)
router.put('/:id/bloquear', authMiddleware, async (req, res) => {
    if (req.user.tipo !== 'admin') return res.status(403).json({ error: 'Acesso negado.' });
    const { status_cadastro } = req.body;
    try {
        const pool = await getConnection();
        await pool.request()
            .input('id', sql.Int, req.params.id)
            .input('status', sql.VarChar, status_cadastro)
            .query('UPDATE Usuarios SET status_cadastro = @status WHERE id = @id');
        res.json({ message: `Usuário ${status_cadastro === 'bloqueado' ? 'bloqueado' : 'reativado'}.` });
    } catch (err) {
        res.status(500).json({ error: 'Erro ao atualizar usuário.' });
    }
});

module.exports = router;
