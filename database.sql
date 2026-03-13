-- ============================================================
--  SOULFORE DATABASE - Script de Criação Completo
--  Banco: SoulforeDB | SQL Server (SQLEXPRESS)
--  Executar como: aluno / aluno
-- ============================================================

-- Criar banco se não existir
IF NOT EXISTS (SELECT name FROM sys.databases WHERE name = 'SoulforeDB')
BEGIN
    CREATE DATABASE SoulforeDB;
END
GO

USE SoulforeDB;
GO

-- ============================================================
-- TABELA: Usuarios
-- ============================================================
IF OBJECT_ID('Usuarios', 'U') IS NOT NULL DROP TABLE Usuarios;
GO

CREATE TABLE Usuarios (
    id               INT           IDENTITY(1,1) PRIMARY KEY,
    nome             VARCHAR(120)  NOT NULL,
    cpf              CHAR(11)      NOT NULL UNIQUE,
    data_nascimento  DATE          NULL,
    telefone         VARCHAR(20)   NULL,
    email            VARCHAR(150)  NOT NULL UNIQUE,
    senha            VARCHAR(255)  NOT NULL,
    tipo             VARCHAR(10)   NOT NULL DEFAULT 'cliente' CHECK (tipo IN ('cliente','admin')),
    foto_perfil      VARCHAR(500)  NULL,
    endereco         VARCHAR(300)  NULL,
    status_cadastro  VARCHAR(10)   NOT NULL DEFAULT 'ativo' CHECK (status_cadastro IN ('ativo','bloqueado')),
    data_cadastro    DATETIME      NOT NULL DEFAULT GETDATE()
);
GO

-- ============================================================
-- TABELA: Produtos (Peças do acervo)
-- ============================================================
IF OBJECT_ID('Produtos', 'U') IS NOT NULL DROP TABLE Produtos;
GO

CREATE TABLE Produtos (
    id              INT            IDENTITY(1,1) PRIMARY KEY,
    nome            VARCHAR(200)   NOT NULL,
    descricao       TEXT           NULL,
    categoria       VARCHAR(50)    NULL,   -- Feminino, Masculino, Infantil, Festa, Casamento...
    tamanho         VARCHAR(20)    NULL,   -- PP, P, M, G, GG, 36, 38...
    cor             VARCHAR(50)    NULL,
    tipo_evento     VARCHAR(80)    NULL,   -- Festa, Casamento, Formatura, Corporativo
    preco_aluguel   DECIMAL(10,2)  NOT NULL,
    valor_reposicao DECIMAL(10,2)  NOT NULL DEFAULT 0, -- RN04/RN08: valor de mercado para caucao e avarias
    estoque         INT            NOT NULL DEFAULT 1,
    imagem          VARCHAR(500)   NULL,   -- URL da imagem principal
    imagem2         VARCHAR(500)   NULL,
    imagem3         VARCHAR(500)   NULL,
    politica_uso    TEXT           NULL,
    disponivel      BIT            NOT NULL DEFAULT 1,
    data_cadastro   DATETIME       NOT NULL DEFAULT GETDATE()
);
GO

-- ============================================================
-- TABELA: Locacoes (Reservas/Aluguéis)
-- ============================================================
IF OBJECT_ID('ItensLocacao', 'U') IS NOT NULL DROP TABLE ItensLocacao;
GO
IF OBJECT_ID('Locacoes', 'U') IS NOT NULL DROP TABLE Locacoes;
GO

CREATE TABLE Locacoes (
    id                      INT           IDENTITY(1,1) PRIMARY KEY,
    id_cliente              INT           NOT NULL REFERENCES Usuarios(id),
    data_retirada           DATE          NOT NULL,
    data_devolucao_prevista DATE          NOT NULL,
    data_devolucao_real     DATE          NULL,
    status                  VARCHAR(20)   NOT NULL DEFAULT 'pendente'
                            CHECK (status IN ('pendente','confirmado','em_andamento','finalizado','cancelado')),
    -- Valores financeiros
    valor_total             DECIMAL(10,2) NOT NULL,
    valor_sinal_pago        DECIMAL(10,2) NOT NULL DEFAULT 0, -- RN01: 30% do valor total
    valor_caucao            DECIMAL(10,2) NOT NULL DEFAULT 0, -- RN04: 40% do valor de reposicao
    valor_multa_atraso      DECIMAL(10,2) NOT NULL DEFAULT 0, -- RN02: 50%/dia de atraso
    valor_taxa_limpeza      DECIMAL(10,2) NOT NULL DEFAULT 0, -- RN09: 15% por higienizacao
    valor_danos             DECIMAL(10,2) NOT NULL DEFAULT 0, -- RN08: valor_reposicao + 20%
    -- Forma de pagamento do sinal
    forma_pagamento         VARCHAR(20)   NULL CHECK (forma_pagamento IN ('cartao','pix','boleto')),
    -- Modalidade de caucao
    modalidade_caucao       VARCHAR(20)   NULL CHECK (modalidade_caucao IN ('cartao','deposito','promissoria')),
    -- Entrega
    opcao_entrega           VARCHAR(10)   NULL CHECK (opcao_entrega IN ('retirada','entrega')),
    endereco_entrega        VARCHAR(300)  NULL,
    cupom_desconto          VARCHAR(30)   NULL,
    valor_desconto          DECIMAL(10,2) NOT NULL DEFAULT 0,
    -- Controle
    data_criacao            DATETIME      NOT NULL DEFAULT GETDATE(),
    observacoes             TEXT          NULL
);
GO

-- ============================================================
-- TABELA: ItensLocacao
-- ============================================================
CREATE TABLE ItensLocacao (
    id              INT           IDENTITY(1,1) PRIMARY KEY,
    id_locacao      INT           NOT NULL REFERENCES Locacoes(id),
    id_produto      INT           NOT NULL REFERENCES Produtos(id),
    quantidade      INT           NOT NULL DEFAULT 1,
    valor_unitario  DECIMAL(10,2) NOT NULL,
    -- RN07/RN08/RN09: controle de estado na devolucao
    houve_avaria    BIT           NOT NULL DEFAULT 0,
    descricao_avaria TEXT         NULL,
    taxa_limpeza_aplicada BIT     NOT NULL DEFAULT 0,
    estado_devolucao VARCHAR(20)  NULL CHECK (estado_devolucao IN ('ok','sujo','danificado','extraviado'))
);
GO

-- ============================================================
-- TABELA: Favoritos
-- ============================================================
IF OBJECT_ID('Favoritos', 'U') IS NOT NULL DROP TABLE Favoritos;
GO

CREATE TABLE Favoritos (
    id           INT  IDENTITY(1,1) PRIMARY KEY,
    id_usuario   INT  NOT NULL REFERENCES Usuarios(id) ON DELETE CASCADE,
    id_produto   INT  NOT NULL REFERENCES Produtos(id) ON DELETE CASCADE,
    data_adicao  DATETIME NOT NULL DEFAULT GETDATE(),
    CONSTRAINT UQ_Favorito UNIQUE (id_usuario, id_produto)
);
GO

-- ============================================================
-- TABELA: Cupons
-- ============================================================
IF OBJECT_ID('Cupons', 'U') IS NOT NULL DROP TABLE Cupons;
GO

CREATE TABLE Cupons (
    id            INT           IDENTITY(1,1) PRIMARY KEY,
    codigo        VARCHAR(30)   NOT NULL UNIQUE,
    desconto_pct  DECIMAL(5,2)  NOT NULL, -- ex: 10.00 = 10%
    valido_ate    DATE          NOT NULL,
    ativo         BIT           NOT NULL DEFAULT 1,
    usos_max      INT           NULL,
    usos_atual    INT           NOT NULL DEFAULT 0
);
GO

-- ============================================================
-- DADOS INICIAIS: Admin + Produtos de exemplo
-- ============================================================

-- Senha: admin123 (bcrypt hash gerado com rounds=10)
INSERT INTO Usuarios (nome, cpf, email, senha, tipo)
VALUES (
    'Administrador Soulfore',
    '00000000000',
    'admin@soulfore.com',
    '$2b$10$N9qo8uLOickgx2ZMRZoMyeIjZAgcfl7p92ldGxad68LJZdL17lh3y', -- admin123
    'admin'
);
GO

-- Produtos de exemplo para visualização
INSERT INTO Produtos (nome, descricao, categoria, tamanho, cor, tipo_evento, preco_aluguel, valor_reposicao, estoque, imagem)
VALUES
('Vestido de Festa Longo Bordô',    'Vestido longo de festa com bordados florais, decote em V, ideal para festas de gala e formaturas.', 'Feminino', 'M',  'Bordô',     'Festa',       120.00, 800.00,  2, 'https://images.unsplash.com/photo-1566479179817-e7e8e3f1d4f7?w=400'),
('Smoking Preto Completo',          'Smoking clássico preto com lapela de cetim, inclui camisa branca e gravata borboleta.',               'Masculino','42', 'Preto',     'Casamento',   150.00, 1200.00, 1, 'https://images.unsplash.com/photo-1594938298603-c8148c4b4d47?w=400'),
('Vestido de Noiva Princesa',       'Vestido de noiva com saia volumosa, renda no corpete e cauda longa. Sonho realizado.',                'Feminino', 'P',  'Branco',    'Casamento',   350.00, 3500.00, 1, 'https://images.unsplash.com/photo-1519741497674-611481863552?w=400'),
('Fantasia Infantil Cinderela',     'Fantasia da Cinderela para crianças de 4 a 8 anos, com tiara e luvas inclusas.',                     'Infantil', '6',  'Azul',      'Festa',        45.00,  200.00,  3, 'https://images.unsplash.com/photo-1503454537195-1dcabb73ffb9?w=400'),
('Conjunto Executivo Feminino',     'Conjunto de blazer e calça social feminino, perfeito para formaturas e eventos corporativos.',        'Feminino', 'G',  'Cinza',     'Corporativo',  80.00,  600.00,  2, 'https://images.unsplash.com/photo-1594744803329-e58b31de8bf5?w=400'),
('Terno Azul Marinho Slim',         'Terno slim fit azul marinho, moderno e elegante para casamentos e formaturas.',                       'Masculino','40', 'Azul',      'Casamento',   130.00, 1000.00, 2, 'https://images.unsplash.com/photo-1507679799987-c73779587ccf?w=400'),
('Vestido Midi Floral Rosa',        'Vestido midi com estampa floral delicada, ideal para festas ao ar livre e bodas.',                    'Feminino', 'PP', 'Rosa',      'Festa',        75.00,  450.00,  3, 'https://images.unsplash.com/photo-1485968579580-b6d095142e6e?w=400'),
('Roupa Caipira Masculina',         'Conjunto xadrez completo para festas juninas: camisa, calça e chapéu de palha.',                     'Masculino','M',  'Xadrez',    'Festa Junina',  35.00,  180.00,  5, 'https://images.unsplash.com/photo-1558618666-fcd25c85cd64?w=400');
GO

-- Cupom de teste
INSERT INTO Cupons (codigo, desconto_pct, valido_ate) VALUES ('SOULFORE10', 10.00, '2026-12-31');
GO

PRINT '✅ Banco SoulforeDB criado com sucesso!';
PRINT '   Admin: admin@soulfore.com | Senha: admin123';
GO
