const express = require('express');
const router = express.Router();
const { getConnection, sql } = require('../db');
const authMiddleware = require('../middleware/authMiddleware');

// POST /api/locacoes — Criar nova locação/reserva
router.post('/', authMiddleware, async (req, res) => {
    const usuarioId = req.user.id;
    const { itens, data_retirada, data_devolucao, forma_pagamento, modalidade_caucao, opcao_entrega, endereco_entrega, cupom_desconto } = req.body;

    if (!itens || !data_retirada || !data_devolucao || !forma_pagamento) {
        return res.status(400).json({ error: 'Itens, datas e forma de pagamento são obrigatórios.' });
    }

    const pool = await getConnection();
    const transaction = new sql.Transaction(pool);

    try {
        // RN10: verificar se cliente não está bloqueado
        const clienteCheck = await pool.request()
            .input('id', sql.Int, usuarioId)
            .query('SELECT status_cadastro FROM Usuarios WHERE id = @id');
        if (clienteCheck.recordset[0].status_cadastro === 'bloqueado') {
            return res.status(403).json({ error: 'Conta bloqueada por pendências. Entre em contato com a loja.' });
        }

        await transaction.begin();

        let valorTotal = 0;
        let valorCaucao = 0;
        const itensProcessados = [];

        // Verificar estoque e calcular valores
        for (const item of itens) {
            const prod = await transaction.request()
                .input('id', sql.Int, item.id_produto)
                .query('SELECT id, nome, preco_aluguel, valor_reposicao, estoque FROM Produtos WHERE id = @id AND disponivel = 1');

            if (prod.recordset.length === 0) {
                throw new Error(`Produto ID ${item.id_produto} não encontrado.`);
            }
            const p = prod.recordset[0];
            if (p.estoque < item.quantidade) {
                throw new Error(`Estoque insuficiente para "${p.nome}". Disponível: ${p.estoque}.`);
            }

            const subtotal = p.preco_aluguel * item.quantidade;
            valorTotal += subtotal;
            // RN04: caução = 40% do valor de reposição
            valorCaucao += p.valor_reposicao * item.quantidade * 0.4;

            itensProcessados.push({
                id_produto: item.id_produto,
                quantidade: item.quantidade,
                valor_unitario: p.preco_aluguel
            });
        }

        // Cupom de desconto
        let valorDesconto = 0;
        if (cupom_desconto) {
            const cupomResult = await transaction.request()
                .input('codigo', sql.VarChar, cupom_desconto.toUpperCase())
                .query(`SELECT * FROM Cupons WHERE codigo = @codigo AND ativo = 1 AND valido_ate >= CAST(GETDATE() AS DATE)
                        AND (usos_max IS NULL OR usos_atual < usos_max)`);
            if (cupomResult.recordset.length > 0) {
                const cupom = cupomResult.recordset[0];
                valorDesconto = valorTotal * (cupom.desconto_pct / 100);
                await transaction.request()
                    .input('codigo', sql.VarChar, cupom_desconto.toUpperCase())
                    .query('UPDATE Cupons SET usos_atual = usos_atual + 1 WHERE codigo = @codigo');
            }
        }

        // RN01: sinal = 30% do valor total (já descontado)
        const valorFinal = valorTotal - valorDesconto;
        const valorSinal = valorFinal * 0.3;

        // Inserir locação
        const insertResult = await transaction.request()
            .input('id_cliente', sql.Int, usuarioId)
            .input('data_retirada', sql.Date, data_retirada)
            .input('data_devolucao_prevista', sql.Date, data_devolucao)
            .input('valor_total', sql.Decimal, valorFinal)
            .input('valor_sinal_pago', sql.Decimal, valorSinal)
            .input('valor_caucao', sql.Decimal, valorCaucao)
            .input('forma_pagamento', sql.VarChar, forma_pagamento)
            .input('modalidade_caucao', sql.VarChar, modalidade_caucao || null)
            .input('opcao_entrega', sql.VarChar, opcao_entrega || 'retirada')
            .input('endereco_entrega', sql.VarChar, endereco_entrega || null)
            .input('cupom_desconto', sql.VarChar, cupom_desconto || null)
            .input('valor_desconto', sql.Decimal, valorDesconto)
            .query(`
                INSERT INTO Locacoes (id_cliente, data_retirada, data_devolucao_prevista, status,
                    valor_total, valor_sinal_pago, valor_caucao, forma_pagamento, modalidade_caucao,
                    opcao_entrega, endereco_entrega, cupom_desconto, valor_desconto)
                OUTPUT inserted.id
                VALUES (@id_cliente, @data_retirada, @data_devolucao_prevista, 'pendente',
                    @valor_total, @valor_sinal_pago, @valor_caucao, @forma_pagamento, @modalidade_caucao,
                    @opcao_entrega, @endereco_entrega, @cupom_desconto, @valor_desconto)
            `);

        const idLocacao = insertResult.recordset[0].id;

        // Inserir itens e baixar estoque
        for (const item of itensProcessados) {
            await transaction.request()
                .input('id_locacao', sql.Int, idLocacao)
                .input('id_produto', sql.Int, item.id_produto)
                .input('quantidade', sql.Int, item.quantidade)
                .input('valor_unitario', sql.Decimal, item.valor_unitario)
                .query(`INSERT INTO ItensLocacao (id_locacao, id_produto, quantidade, valor_unitario)
                        VALUES (@id_locacao, @id_produto, @quantidade, @valor_unitario)`);

            await transaction.request()
                .input('id', sql.Int, item.id_produto)
                .input('qty', sql.Int, item.quantidade)
                .query('UPDATE Produtos SET estoque = estoque - @qty WHERE id = @id');
        }

        await transaction.commit();

        res.status(201).json({
            message: 'Reserva criada com sucesso!',
            id: idLocacao,
            valor_total: valorFinal,
            valor_sinal: valorSinal,
            valor_caucao: valorCaucao,
            saldo_restante: valorFinal - valorSinal
        });
    } catch (err) {
        await transaction.rollback();
        console.error('Erro ao criar locação:', err);
        res.status(400).json({ error: err.message || 'Erro ao criar reserva.' });
    }
});

// GET /api/locacoes/minhas — Minhas reservas
router.get('/minhas', authMiddleware, async (req, res) => {
    try {
        const pool = await getConnection();
        const result = await pool.request()
            .input('id_cliente', sql.Int, req.user.id)
            .query(`
                SELECT l.*, 
                    (SELECT COUNT(*) FROM ItensLocacao WHERE id_locacao = l.id) as total_itens
                FROM Locacoes l
                WHERE l.id_cliente = @id_cliente
                ORDER BY l.data_criacao DESC
            `);
        res.json(result.recordset);
    } catch (err) {
        res.status(500).json({ error: 'Erro ao buscar reservas.' });
    }
});

// GET /api/locacoes/:id — Detalhe de uma reserva
router.get('/:id', authMiddleware, async (req, res) => {
    try {
        const pool = await getConnection();
        const locacao = await pool.request()
            .input('id', sql.Int, req.params.id)
            .query('SELECT * FROM Locacoes WHERE id = @id');

        if (locacao.recordset.length === 0) return res.status(404).json({ error: 'Reserva não encontrada.' });

        const loc = locacao.recordset[0];
        // Só dono ou admin pode ver
        if (loc.id_cliente !== req.user.id && req.user.tipo !== 'admin') {
            return res.status(403).json({ error: 'Acesso negado.' });
        }

        const itens = await pool.request()
            .input('id_locacao', sql.Int, req.params.id)
            .query(`
                SELECT il.*, p.nome, p.imagem, p.categoria
                FROM ItensLocacao il
                INNER JOIN Produtos p ON p.id = il.id_produto
                WHERE il.id_locacao = @id_locacao
            `);

        res.json({ ...loc, itens: itens.recordset });
    } catch (err) {
        res.status(500).json({ error: 'Erro ao buscar reserva.' });
    }
});

// PUT /api/locacoes/:id/cancelar — Cancelar reserva (RN03)
router.put('/:id/cancelar', authMiddleware, async (req, res) => {
    try {
        const pool = await getConnection();
        const locacao = await pool.request()
            .input('id', sql.Int, req.params.id)
            .query('SELECT * FROM Locacoes WHERE id = @id');

        if (locacao.recordset.length === 0) return res.status(404).json({ error: 'Reserva não encontrada.' });
        const loc = locacao.recordset[0];

        if (loc.id_cliente !== req.user.id && req.user.tipo !== 'admin') {
            return res.status(403).json({ error: 'Acesso negado.' });
        }
        if (['finalizado', 'cancelado'].includes(loc.status)) {
            return res.status(400).json({ error: 'Reserva não pode ser cancelada.' });
        }

        // RN03: calcular estorno
        const hoje = new Date();
        const retirada = new Date(loc.data_retirada);
        const diasAntecedencia = Math.floor((retirada - hoje) / (1000 * 60 * 60 * 24));
        const estornoTotal = diasAntecedencia > 7;
        const mensagem = estornoTotal
            ? 'Cancelamento com mais de 7 dias. Sinal será estornado integralmente (RN03).'
            : 'Cancelamento com menos de 7 dias. Sinal não será devolvido (RN03).';

        // Devolver estoque
        const itens = await pool.request()
            .input('id_locacao', sql.Int, req.params.id)
            .query('SELECT id_produto, quantidade FROM ItensLocacao WHERE id_locacao = @id_locacao');

        for (const item of itens.recordset) {
            await pool.request()
                .input('id', sql.Int, item.id_produto)
                .input('qty', sql.Int, item.quantidade)
                .query('UPDATE Produtos SET estoque = estoque + @qty WHERE id = @id');
        }

        await pool.request()
            .input('id', sql.Int, req.params.id)
            .query(`UPDATE Locacoes SET status = 'cancelado' WHERE id = @id`);

        res.json({ message: mensagem, estorno_total: estornoTotal });
    } catch (err) {
        res.status(500).json({ error: 'Erro ao cancelar reserva.' });
    }
});

// GET /api/locacoes — Todas as locações (admin)
router.get('/', authMiddleware, async (req, res) => {
    if (req.user.tipo !== 'admin') return res.status(403).json({ error: 'Acesso negado.' });
    try {
        const pool = await getConnection();
        const result = await pool.request().query(`
            SELECT l.*, u.nome as cliente_nome, u.email as cliente_email, u.telefone as cliente_tel
            FROM Locacoes l
            INNER JOIN Usuarios u ON u.id = l.id_cliente
            ORDER BY l.data_criacao DESC
        `);
        res.json(result.recordset);
    } catch (err) {
        res.status(500).json({ error: 'Erro ao buscar locações.' });
    }
});

// PUT /api/locacoes/:id/status — Admin atualiza status
router.put('/:id/status', authMiddleware, async (req, res) => {
    if (req.user.tipo !== 'admin') return res.status(403).json({ error: 'Acesso negado.' });
    const { status, data_devolucao_real, houve_avaria, taxa_limpeza, observacoes } = req.body;

    try {
        const pool = await getConnection();
        const locacao = await pool.request()
            .input('id', sql.Int, req.params.id)
            .query('SELECT * FROM Locacoes WHERE id = @id');

        if (locacao.recordset.length === 0) return res.status(404).json({ error: 'Locação não encontrada.' });
        const loc = locacao.recordset[0];

        let multa = 0;
        let taxaLimpeza = 0;

        if (status === 'finalizado' && data_devolucao_real) {
            const prevista = new Date(loc.data_devolucao_prevista);
            const real = new Date(data_devolucao_real);
            const atraso = Math.max(0, Math.floor((real - prevista) / (1000 * 60 * 60 * 24)));

            if (atraso > 0) {
                // RN02: multa de 50% da diária por dia de atraso
                const itens = await pool.request()
                    .input('id_locacao', sql.Int, req.params.id)
                    .query('SELECT SUM(valor_unitario * quantidade) as total FROM ItensLocacao WHERE id_locacao = @id_locacao');
                const valorDiaria = itens.recordset[0].total || 0;
                multa = valorDiaria * 0.5 * atraso;
            }

            // RN09: taxa de limpeza = 15% do valor dos itens sujos
            if (taxa_limpeza) {
                taxaLimpeza = loc.valor_total * 0.15;
            }
        }

        await pool.request()
            .input('id', sql.Int, req.params.id)
            .input('status', sql.VarChar, status)
            .input('data_devolucao_real', sql.Date, data_devolucao_real || null)
            .input('multa', sql.Decimal, multa)
            .input('taxa_limpeza', sql.Decimal, taxaLimpeza)
            .input('observacoes', sql.Text, observacoes || null)
            .query(`
                UPDATE Locacoes SET
                    status = @status,
                    data_devolucao_real = @data_devolucao_real,
                    valor_multa_atraso = @multa,
                    valor_taxa_limpeza = @taxa_limpeza,
                    observacoes = @observacoes
                WHERE id = @id
            `);

        res.json({ message: 'Status atualizado!', multa_calculada: multa, taxa_limpeza: taxaLimpeza });
    } catch (err) {
        console.error(err);
        res.status(500).json({ error: 'Erro ao atualizar status.' });
    }
});

module.exports = router;
