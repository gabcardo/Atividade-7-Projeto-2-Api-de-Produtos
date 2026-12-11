const $ = (id) => document.getElementById(id);
let pagina = 1;

async function requisitar(url) {
    const response = await fetch(url);
    const dados = await response.json();
    if (!response.ok) throw new Error(dados.erro);
    return dados;
}

function criar(tag, texto) {
    const elemento = document.createElement(tag);
    elemento.textContent = texto;
    return elemento;
}

function criarCartao(p) {
    const cartao = document.createElement("article");
    const imagem = document.createElement("img");
    imagem.src = p.imagem;
    imagem.alt = p.titulo;
    cartao.append(
        imagem,
        criar("h3", p.titulo),
        criar("strong", `US$ ${p.preco.toFixed(2)}`),
        criar("p", `${p.categoria} · estoque: ${p.estoque}`),
        criar("p", p.descricao)
    );
    return cartao;
}

async function carregarProdutos() {
    const params = new URLSearchParams({ page: pagina, limit: $("limit").value });
    const nome = $("nome").value.trim();
    if (nome) params.set("nome", nome);
    if ($("categoria").value) params.set("categoria", $("categoria").value);
    if ($("ordem").value) {
        const [sort, order] = $("ordem").value.split(":");
        params.set("sort", sort);
        params.set("order", order);
    }

    $("status").textContent = "Carregando...";
    $("anterior").disabled = $("proxima").disabled = true;

    try {
        const { metadados, produtos } = await requisitar(`/api/produtos?${params}`);
        $("lista").replaceChildren(...produtos.map(criarCartao));
        $("status").textContent = metadados.totalItens
            ? `${metadados.totalItens} produto(s) encontrado(s)`
            : "Nenhum produto encontrado";
        $("pagina").textContent = `Página ${metadados.page} de ${metadados.totalPaginas || 1}`;
        $("anterior").disabled = !metadados.temPaginaAnterior;
        $("proxima").disabled = !metadados.temProximaPagina;
    } catch (erro) {
        $("lista").replaceChildren();
        $("pagina").textContent = "";
        $("status").textContent = erro.message;
    }
}

// Qualquer mudança nos filtros volta para a primeira página
function reiniciar() {
    pagina = 1;
    carregarProdutos();
}

async function carregarCategorias() {
    try {
        const categorias = await requisitar("/api/categorias");
        for (const c of categorias) {
            $("categoria").add(new Option(c.nome, c.slug));
        }
    } catch (erro) {
        $("status").textContent = erro.message;
    }
}

$("pesquisar").addEventListener("click", reiniciar);
$("nome").addEventListener("keydown", (e) => { if (e.key === "Enter") reiniciar(); });
["categoria", "ordem", "limit"].forEach((id) => $(id).addEventListener("change", reiniciar));
$("anterior").addEventListener("click", () => { pagina--; carregarProdutos(); });
$("proxima").addEventListener("click", () => { pagina++; carregarProdutos(); });

carregarCategorias();
carregarProdutos();
