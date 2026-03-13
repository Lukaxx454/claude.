const express = require('express');
const router = express.Router();
const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');
const { getConnection, sql } = require('../db');

// POST /api/auth/register
router.post('/register', async (req, res) => {
    const { nome, cpf, data_nascimento, telefone, email, senha } = req.body;

    if (!nome || !cpf || !email || !senha) {
        return res.status(400).json({ error: 'Nome, CPF, e-mail e senha são obrigatórios.' });
    }
    if (cpf.replace(/\D/g, '').length !== 11) {
        return res.status(400).json({ error: 'CPF deve ter 11 dígitos.' });
    }

    try {
        const pool = await getConnection();
        const cpfLimpo = cpf.replace(/\D/g, '');

        const existing = await pool.request()
            .input('email', sql.VarChar, email)
            .input('cpf', sql.Char, cpfLimpo)
            .query('SELECT id FROM Usuarios WHERE email = @email OR cpf = @cpf');

        if (existing.recordset.length > 0) {
            return res.status(409).json({ error: 'E-mail ou CPF já cadastrado.' });
        }

        const hashedPassword = await bcrypt.hash(senha, 10);

        const result = await pool.request()
            .input('nome', sql.VarChar, nome)
            .input('cpf', sql.Char, cpfLimpo)
            .input('data_nascimento', sql.Date, data_nascimento || null)
            .input('telefone', sql.VarChar, telefone || null)
            .input('email', sql.VarChar, email)
            .input('senha', sql.VarChar, hashedPassword)
            .query(`
                INSERT INTO Usuarios (nome, cpf, data_nascimento, telefone, email, senha, tipo)
                OUTPUT inserted.id
                VALUES (@nome, @cpf, @data_nascimento, @telefone, @email, @senha, 'cliente')
            `);

        const userId = result.recordset[0].id;
        const token = jwt.sign(
            { id: userId, email, tipo: 'cliente', nome },
            process.env.JWT_SECRET,
            { expiresIn: '7d' }
        );

        res.status(201).json({
            message: 'Conta criada com sucesso!',
            token,
            user: { id: userId, nome, email, tipo: 'cliente' }
        });
    } catch (err) {
        console.error('Erro no registro:', err);
        res.status(500).json({ error: 'Erro interno. Tente novamente.' });
    }
});

// POST /api/auth/login
router.post('/login', async (req, res) => {
    const { email, senha } = req.body;

    if (!email || !senha) {
        return res.status(400).json({ error: 'E-mail e senha são obrigatórios.' });
    }

    try {
        const pool = await getConnection();
        const result = await pool.request()
            .input('email', sql.VarChar, email)
            .query('SELECT id, nome, email, senha, tipo, status_cadastro FROM Usuarios WHERE email = @email');

        if (result.recordset.length === 0) {
            return res.status(401).json({ error: 'E-mail ou senha incorretos.' });
        }

        const user = result.recordset[0];

        // RN10: bloquear cliente inadimplente
        if (user.status_cadastro === 'bloqueado') {
            return res.status(403).json({ error: 'Sua conta está bloqueada por pendências financeiras. Entre em contato com a loja.' });
        }

        const match = await bcrypt.compare(senha, user.senha);
        if (!match) {
            return res.status(401).json({ error: 'E-mail ou senha incorretos.' });
        }

        const token = jwt.sign(
            { id: user.id, email: user.email, tipo: user.tipo, nome: user.nome },
            process.env.JWT_SECRET,
            { expiresIn: '7d' }
        );

        res.json({
            message: 'Login realizado com sucesso!',
            token,
            user: { id: user.id, nome: user.nome, email: user.email, tipo: user.tipo }
        });
    } catch (err) {
        console.error('Erro no login:', err);
        res.status(500).json({ error: 'Erro interno. Tente novamente.' });
    }
});

module.exports = router;
