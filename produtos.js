const express = require('express');
const router = express.Router();
const { getConnection, sql } = require('../db');
const authMiddleware = require('../middleware/authMiddleware');

// GET /api/produtos — Listar todos (público, com filtros)
router.get('/', async (req, res) => {
    const { categoria, tamanho, cor, tipo_evento, preco_min, preco_max, busca, disponivel } = req.query;
    try {
        const pool = await getConnection();
        let query = 'SELECT * FROM Produtos WHERE 1=1';
        const request = pool.request();

        if (disponivel !== 'false') {
            query += ' AND disponivel = 1 AND estoque > 0';
        }
        if (categoria) {
            query += ' AND categoria = @categoria';
            request.input('categoria', sql.VarChar, categoria);
        }
        if (tamanho) {
            query += ' AND tamanho = @tamanho';
            request.input('tamanho', sql.VarChar, tamanho);
        }
        if (cor) {
            query += ' AND cor = @cor';
            request.input('cor', sql.VarChar, cor);
        }
        if (tipo_evento) {
            query += ' AND tipo_evento = @tipo_evento';
            request.input('tipo_evento', sql.VarChar, tipo_evento);
        }
        if (preco_min) {
            query += ' AND preco_aluguel >= @preco_min';
            request.input('preco_min', sql.Decimal, parseFloat(preco_min));
        }
        if (preco_max) {
            query += ' AND preco_aluguel <= @preco_max';
            request.input('preco_max', sql.Decimal, parseFloat(preco_max));
        }
        if (busca) {
            query += ' AND (nome LIKE @busca OR descricao LIKE @busca OR categoria LIKE @busca)';
            request.input('busca', sql.VarChar, `%${busca}%`);
        }

        query += ' ORDER BY data_cadastro DESC';
        const result = await request.query(query);
        res.json(result.recordset);
    } catch (err) {
        console.error(err);
        res.status(500).json({ error: 'Erro ao buscar produtos.' });
    }
});

// GET /api/produtos/:id — Detalhe do produto (público)
router.get('/:id', async (req, res) => {
    try {
        const pool = await getConnection();
        const result = await pool.request()
            .input('id', sql.Int, req.params.id)
            .query('SELECT * FROM Produtos WHERE id = @id');
        if (result.recordset.length === 0) return res.status(404).json({ error: 'Produto não encontrado.' });
        res.json(result.recordset[0]);
    } catch (err) {
        res.status(500).json({ error: 'Erro ao buscar produto.' });
    }
});

// POST /api/produtos — Criar (admin)
router.post('/', authMiddleware, async (req, res) => {
    if (req.user.tipo !== 'admin') return res.status(403).json({ error: 'Acesso negado.' });
    const { nome, descricao, categoria, tamanho, cor, tipo_evento, preco_aluguel, valor_reposicao, estoque, imagem, imagem2, imagem3, politica_uso } = req.body;
    if (!nome || !preco_aluguel) return res.status(400).json({ error: 'Nome e preço são obrigatórios.' });
    try {
        const pool = await getConnection();
        const result = await pool.request()
            .input('nome', sql.VarChar, nome)
            .input('descricao', sql.Text, descricao || null)
            .input('categoria', sql.VarChar, categoria || null)
            .input('tamanho', sql.VarChar, tamanho || null)
            .input('cor', sql.VarChar, cor || null)
            .input('tipo_evento', sql.VarChar, tipo_evento || null)
            .input('preco_aluguel', sql.Decimal, parseFloat(preco_aluguel))
            .input('valor_reposicao', sql.Decimal, parseFloat(valor_reposicao || 0))
            .input('estoque', sql.Int, parseInt(estoque || 1))
            .input('imagem', sql.VarChar, imagem || null)
            .input('imagem2', sql.VarChar, imagem2 || null)
            .input('imagem3', sql.VarChar, imagem3 || null)
            .input('politica_uso', sql.Text, politica_uso || null)
            .query(`
                INSERT INTO Produtos (nome, descricao, categoria, tamanho, cor, tipo_evento, preco_aluguel, valor_reposicao, estoque, imagem, imagem2, imagem3, politica_uso)
                OUTPUT inserted.id
                VALUES (@nome, @descricao, @categoria, @tamanho, @cor, @tipo_evento, @preco_aluguel, @valor_reposicao, @estoque, @imagem, @imagem2, @imagem3, @politica_uso)
            `);
        res.status(201).json({ message: 'Produto cadastrado!', id: result.recordset[0].id });
    } catch (err) {
        console.error(err);
        res.status(500).json({ error: 'Erro ao criar produto.' });
    }
});

// PUT /api/produtos/:id — Editar (admin)
router.put('/:id', authMiddleware, async (req, res) => {
    if (req.user.tipo !== 'admin') return res.status(403).json({ error: 'Acesso negado.' });
    const { nome, descricao, categoria, tamanho, cor, tipo_evento, preco_aluguel, valor_reposicao, estoque, imagem, imagem2, imagem3, politica_uso, disponivel } = req.body;
    try {
        const pool = await getConnection();
        await pool.request()
            .input('id', sql.Int, req.params.id)
            .input('nome', sql.VarChar, nome)
            .input('descricao', sql.Text, descricao || null)
            .input('categoria', sql.VarChar, categoria || null)
            .input('tamanho', sql.VarChar, tamanho || null)
            .input('cor', sql.VarChar, cor || null)
            .input('tipo_evento', sql.VarChar, tipo_evento || null)
            .input('preco_aluguel', sql.Decimal, parseFloat(preco_aluguel))
            .input('valor_reposicao', sql.Decimal, parseFloat(valor_reposicao || 0))
            .input('estoque', sql.Int, parseInt(estoque || 1))
            .input('imagem', sql.VarChar, imagem || null)
            .input('imagem2', sql.VarChar, imagem2 || null)
            .input('imagem3', sql.VarChar, imagem3 || null)
            .input('politica_uso', sql.Text, politica_uso || null)
            .input('disponivel', sql.Bit, disponivel !== undefined ? disponivel : 1)
            .query(`
                UPDATE Produtos SET nome=@nome, descricao=@descricao, categoria=@categoria,
                tamanho=@tamanho, cor=@cor, tipo_evento=@tipo_evento, preco_aluguel=@preco_aluguel,
                valor_reposicao=@valor_reposicao, estoque=@estoque, imagem=@imagem,
                imagem2=@imagem2, imagem3=@imagem3, politica_uso=@politica_uso, disponivel=@disponivel
                WHERE id = @id
            `);
        res.json({ message: 'Produto atualizado!' });
    } catch (err) {
        console.error(err);
        res.status(500).json({ error: 'Erro ao atualizar produto.' });
    }
});

// DELETE /api/produtos/:id — Remover (admin)
router.delete('/:id', authMiddleware, async (req, res) => {
    if (req.user.tipo !== 'admin') return res.status(403).json({ error: 'Acesso negado.' });
    try {
        const pool = await getConnection();
        await pool.request()
            .input('id', sql.Int, req.params.id)
            .query('UPDATE Produtos SET disponivel = 0 WHERE id = @id');
        res.json({ message: 'Produto removido do catálogo.' });
    } catch (err) {
        res.status(500).json({ error: 'Erro ao remover produto.' });
    }
});

module.exports = router;
