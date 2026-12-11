const express = require("express");
const router = express.Router();

const API = "https://dummyjson.com/products";
const CAMPOS_ORDENACAO = ["titulo", "preco"];
const DIRECOES = ["asc", "desc"];
const LIMITE_MAXIMO = 100;

// Erro que já carrega o status HTTP que será devolvido ao cliente
class ErroHttp extends Error {
    constructor(status, mensagem) {
        super(mensagem);
        this.status = status;
    }
}

// Único ponto de acesso à API externa
async function consultarApi(caminho = "") {
    let response;

    try {
        response = await fetch(API + caminho, { signal: AbortSignal.timeout(10000) });
    } catch (erro) {
        throw new ErroHttp(502, "Não foi possível conectar à API externa");
    }

    if (!response.ok) {
        if (response.status === 404) {
            throw new ErroHttp(404, "Produto não encontrado");
        }
        throw new ErroHttp(502, `A API externa respondeu com status ${response.status}`);
    }

    return await response.json();
}

// Retorna somente os atributos pedidos
function formatarProduto(p) {
    return {
        id: p.id,
        titulo: p.title,
        descricao: p.description,
        preco: p.price,
        categoria: p.category,
        estoque: p.stock,
        imagem: p.thumbnail
    };
}

async function buscarCategorias() {
    const categorias = await consultarApi("/categories");
    return categorias.map((c) => ({ slug: c.slug, nome: c.name }));
}

// Lê um parâmetro de texto opcional da query string
function lerTexto(query, nome) {
    const valor = query[nome];
    if (valor === undefined) return undefined;

    if (typeof valor !== "string" || !valor.trim()) {
        throw new ErroHttp(400, `O parâmetro '${nome}' deve ser um texto não vazio`);
    }
    return valor.trim();
}

// Lê um inteiro positivo opcional (page e limit)
function lerInteiro(query, nome, padrao) {
    const valor = query[nome];
    if (valor === undefined) return padrao;

    if (!/^[1-9]\d*$/.test(valor)) {
        throw new ErroHttp(400, `O parâmetro '${nome}' deve ser um número inteiro positivo`);
    }
    return Number(valor);
}

function validarParametros(query) {
    const parametros = {
        nome: lerTexto(query, "nome"),
        categoria: lerTexto(query, "categoria")?.toLowerCase(),
        sort: lerTexto(query, "sort"),
        order: lerTexto(query, "order")?.toLowerCase(),
        page: lerInteiro(query, "page", 1),
        limit: lerInteiro(query, "limit", 10)
    };

    if (parametros.limit > LIMITE_MAXIMO) {
        throw new ErroHttp(400, `O parâmetro 'limit' deve ser no máximo ${LIMITE_MAXIMO}`);
    }
    if (parametros.sort && !CAMPOS_ORDENACAO.includes(parametros.sort)) {
        throw new ErroHttp(400, "O parâmetro 'sort' deve ser 'titulo' ou 'preco'");
    }
    if (parametros.order && !DIRECOES.includes(parametros.order)) {
        throw new ErroHttp(400, "O parâmetro 'order' deve ser 'asc' ou 'desc'");
    }
    return parametros;
}

// Filtro -> ordenação -> paginação (usada na listagem e na busca)
async function listarProdutos(query) {
    const { nome, categoria, sort, order = "asc", page, limit } = validarParametros(query);

    if (categoria) {
        const categorias = await buscarCategorias();
        if (!categorias.some((c) => c.slug === categoria)) {
            throw new ErroHttp(404, `Categoria '${categoria}' não encontrada`);
        }
    }

    // limit=0 traz todos os itens: a API não combina busca por nome com categoria,
    // então o restante é feito aqui no servidor
    let caminho = "?limit=0";
    if (categoria) {
        caminho = `/category/${encodeURIComponent(categoria)}?limit=0`;
    } else if (nome) {
        caminho = `/search?q=${encodeURIComponent(nome)}&limit=0`;
    }

    const dados = await consultarApi(caminho);
    let produtos = dados.products.map(formatarProduto);

    if (nome) {
        const termo = nome.toLowerCase();
        produtos = produtos.filter((p) => p.titulo.toLowerCase().includes(termo));
    }

    if (sort) {
        const direcao = order === "desc" ? -1 : 1;
        produtos.sort((a, b) => {
            const resultado = sort === "preco"
                ? a.preco - b.preco
                : a.titulo.localeCompare(b.titulo);
            return resultado * direcao;
        });
    }

    const totalItens = produtos.length;
    const totalPaginas = Math.ceil(totalItens / limit);
    const inicio = (page - 1) * limit;

    return {
        metadados: {
            page,
            limit,
            totalItens,
            totalPaginas,
            temPaginaAnterior: page > 1 && totalPaginas > 0,
            temProximaPagina: page < totalPaginas
        },
        produtos: produtos.slice(inicio, inicio + limit)
    };
}

function tratarErro(res, erro) {
    if (erro instanceof ErroHttp) {
        return res.status(erro.status).json({ erro: erro.message });
    }
    console.error(erro);
    res.status(500).json({ erro: "Erro interno do servidor" });
}

router.get("/categorias", async (req, res) => {
    try {
        res.status(200).json(await buscarCategorias());
    } catch (erro) {
        tratarErro(res, erro);
    }
});

router.get("/produtos", async (req, res) => {
    try {
        res.status(200).json(await listarProdutos(req.query));
    } catch (erro) {
        tratarErro(res, erro);
    }
});

// Precisa vir ANTES de /produtos/:id, senão "buscar" seria lido como um id
router.get("/produtos/buscar", async (req, res) => {
    try {
        if (req.query.nome === undefined) {
            throw new ErroHttp(400, "Informe o parâmetro 'nome'");
        }
        res.status(200).json(await listarProdutos(req.query));
    } catch (erro) {
        tratarErro(res, erro);
    }
});

router.get("/produtos/:id", async (req, res) => {
    try {
        const { id } = req.params;
        if (!/^[1-9]\d*$/.test(id)) {
            throw new ErroHttp(400, "O id deve ser um número inteiro positivo");
        }
        const produto = await consultarApi(`/${id}`);
        res.status(200).json(formatarProduto(produto));
    } catch (erro) {
        tratarErro(res, erro);
    }
});

module.exports = router;
