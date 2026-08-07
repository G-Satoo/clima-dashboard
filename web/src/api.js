// ============================================================
// Cliente da API
//
// O driver "pg" devolve colunas NUMERIC como STRING (ex: "20.40"),
// para não perder precisão. O Recharts, porém, precisa de number:
// se receber string ele não quebra, só desenha o eixo/linha vazios,
// sem erro nenhum no console. Por isso TODA leitura que passa por
// aqui é convertida com Number() antes de sair desta função.
// ============================================================

const URL_BASE = import.meta.env.VITE_API_URL || "http://localhost:3001";

/**
 * Converte para número os campos que o Postgres manda como string.
 * Number(null) e Number(undefined) viram NaN/0 sem lançar erro,
 * então cobrimos esse caso mantendo null quando o valor original
 * é null/undefined (cidade sem medição ainda, por exemplo).
 *
 * String vazia entra no mesmo tratamento — Number("") é 0, não
 * NaN, então sem essa guarda uma medição "vazia" viraria
 * silenciosamente zero grau em vez de continuar ausente.
 */
function paraNumero(valor) {
  if (valor === null || valor === undefined || valor === "") return null;
  return Number(valor);
}

async function buscarJson(caminho) {
  const resposta = await fetch(`${URL_BASE}${caminho}`);

  if (!resposta.ok) {
    throw new Error(`A API respondeu ${resposta.status} em ${caminho}`);
  }

  return resposta.json();
}

/**
 * GET /api/cidades
 * GET /api/cidades?todas=true
 *
 * Sem "todas": só as ativas, para a tela principal. Com "todas":
 * as 27 capitais inteiras, para o painel de seleção.
 */
export async function buscarCidades({ todas = false } = {}) {
  const linhas = await buscarJson(`/api/cidades${todas ? "?todas=true" : ""}`);

  return linhas.map((cidade) => ({
    ...cidade,
    latitude: paraNumero(cidade.latitude),
    longitude: paraNumero(cidade.longitude),
    temperatura: paraNumero(cidade.temperatura),
    sensacao: paraNumero(cidade.sensacao),
    umidade: paraNumero(cidade.umidade),
    vento: paraNumero(cidade.vento),
  }));
}

/**
 * PATCH /api/cidades/:id
 * Liga/desliga a coleta de uma localidade.
 */
export async function atualizarCidade(id, ativa) {
  const resposta = await fetch(`${URL_BASE}/api/cidades/${id}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ ativa }),
  });

  if (!resposta.ok) {
    const corpo = await resposta.json().catch(() => ({}));
    throw new Error(corpo.erro || `A API respondeu ${resposta.status} em /api/cidades/${id}`);
  }

  return resposta.json();
}

/**
 * PATCH /api/cidades/ativas
 * Substitui de uma vez só quais localidades estão ativas.
 * Devolve { cidades, importando } — "importando" traz os ids que
 * ganharam uma importação de histórico em segundo plano por não
 * terem nenhuma medição ainda.
 */
export async function atualizarCidadesAtivas(ids) {
  const resposta = await fetch(`${URL_BASE}/api/cidades/ativas`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ ids }),
  });

  const corpo = await resposta.json().catch(() => ({}));

  if (!resposta.ok) {
    throw new Error(corpo.erro || `A API respondeu ${resposta.status} em /api/cidades/ativas`);
  }

  return corpo;
}

/**
 * GET /api/importacao/status
 * Progresso da importação de histórico em segundo plano.
 */
export async function buscarStatusImportacao() {
  return buscarJson("/api/importacao/status");
}

/**
 * GET /api/medicoes/diario?cidade=&dias=
 * Série diária (média/mínima/máxima) de uma cidade.
 */
export async function buscarSerieDiaria(cidadeId, dias) {
  const linhas = await buscarJson(
    `/api/medicoes/diario?cidade=${encodeURIComponent(cidadeId)}&dias=${encodeURIComponent(dias)}`
  );

  return linhas.map((ponto) => ({
    ...ponto,
    leituras: paraNumero(ponto.leituras),
    media: paraNumero(ponto.media),
    minima: paraNumero(ponto.minima),
    maxima: paraNumero(ponto.maxima),
  }));
}

/**
 * GET /api/coletar/status
 * Se tem coleta rodando agora e quando foi/será a próxima.
 */
export async function buscarStatusColeta() {
  return buscarJson("/api/coletar/status");
}

/**
 * POST /api/coletar
 * Dispara uma coleta manual. A API protege com duas travas: 409
 * se já tem uma rodando, 429 se foi cedo demais desde a última —
 * o erro lançado carrega "status" e "aguardarSegundos" para quem
 * chamar decidir a mensagem certa.
 */
export async function dispararColeta() {
  const resposta = await fetch(`${URL_BASE}/api/coletar`, { method: "POST" });
  const corpo = await resposta.json().catch(() => ({}));

  if (!resposta.ok) {
    const erro = new Error(corpo.erro || `A API respondeu ${resposta.status} em /api/coletar`);
    erro.status = resposta.status;
    erro.aguardarSegundos = corpo.aguardarSegundos;
    throw erro;
  }

  return corpo;
}
