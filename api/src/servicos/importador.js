// ============================================================
// Importador de histórico
//
// O coletor (coletor.js) só grava o clima do momento em que roda.
// Para o gráfico ter meses de dado — e para uma localidade recém-
// ativada não nascer vazia — a Open-Meteo tem uma API separada, a
// de arquivo, que devolve o histórico já registrado em vez da
// previsão atual.
//
// Usado pelo script CLI (scripts/importar-historico.js), pelo
// PATCH /api/cidades/ativas (importa em segundo plano quem acabou
// de ser ligado) e pelo POST /api/importar manual — a lógica de
// reamostragem, inserção em lote e retry de 429 mora só aqui.
// ============================================================

import { pool } from "../../db/pool.js";
import { reamostrar } from "../util/reamostragem.js";

const TAMANHO_LOTE = 500;
const PAUSA_ENTRE_CIDADES_MS = 1000;
const MAX_TENTATIVAS_429 = 3;
const ESPERA_429_MS = 10_000;

function esperar(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function formatarData(data) {
  return data.toISOString().slice(0, 10);
}

/** `dias` contados a partir de hoje, do mesmo jeito que o resto da API. */
function calcularPeriodo(dias) {
  const hoje = new Date();
  const fim = new Date(Date.UTC(hoje.getUTCFullYear(), hoje.getUTCMonth(), hoje.getUTCDate()));
  const inicio = new Date(fim);
  inicio.setUTCDate(inicio.getUTCDate() - dias);

  return { dataInicio: formatarData(inicio), dataFim: formatarData(fim) };
}

/**
 * Busca o histórico horário de uma coordenada. 429 é a Open-Meteo
 * pedindo para desacelerar — não é erro nosso, então esperamos 10s
 * e tentamos de novo, até 3 vezes, em vez de desistir na hora.
 */
async function buscarHistorico(latitude, longitude, dataInicio, dataFim) {
  const url = "https://archive-api.open-meteo.com/v1/archive"
    + `?latitude=${latitude}&longitude=${longitude}`
    + `&start_date=${dataInicio}&end_date=${dataFim}`
    + "&hourly=temperature_2m,apparent_temperature,relative_humidity_2m,wind_speed_10m,weather_code"
    + "&timezone=UTC";

  for (let tentativa = 1; tentativa <= MAX_TENTATIVAS_429; tentativa++) {
    const resposta = await fetch(url);

    if (resposta.status === 429) {
      if (tentativa === MAX_TENTATIVAS_429) {
        throw new Error(`limite de requisições (429) após ${MAX_TENTATIVAS_429} tentativas`);
      }
      await esperar(ESPERA_429_MS);
      continue;
    }

    if (!resposta.ok) {
      throw new Error(`API respondeu ${resposta.status}`);
    }

    return resposta.json();
  }
}

/**
 * O arquivo histórico vem em UTC (pedimos timezone=UTC de propósito,
 * igual o coletor em tempo real) e não traz "é dia ou noite" pronto.
 * Aproximamos o fuso local pela longitude (cada 15° ≈ 1 hora) e
 * consideramos dia o intervalo 6h–18h nesse horário aproximado.
 */
function estimarEhDia(horaIso, longitude) {
  const horaUtc = new Date(`${horaIso}Z`);
  if (Number.isNaN(horaUtc.getTime())) return null;

  const offsetHoras = Math.round(longitude / 15);
  const horaLocal = (horaUtc.getUTCHours() + offsetHoras + 24) % 24;

  return horaLocal >= 6 && horaLocal < 18;
}

/**
 * Transforma os arrays paralelos do `hourly` (um array por campo,
 * todos do mesmo tamanho) numa lista de leituras — um objeto por
 * hora — que é o formato que reamostrar() entende.
 */
function paraListaDeLeituras(hourly) {
  const {
    time,
    temperature_2m,
    apparent_temperature,
    relative_humidity_2m,
    wind_speed_10m,
    weather_code,
  } = hourly;

  return time.map((horario, i) => ({
    horario,
    temperatura: temperature_2m[i],
    sensacao: apparent_temperature[i] ?? null,
    umidade: relative_humidity_2m[i] ?? null,
    vento: wind_speed_10m[i] ?? null,
    codigoTempo: weather_code[i] ?? null,
  }));
}

/**
 * Reamostra o histórico horário de uma cidade e monta as linhas no
 * formato que o INSERT espera (mesma ordem de colunas do INSERT em
 * montarInsertLote).
 */
function montarLeituras(cidade, hourly, intervalo) {
  const { selecionadas, visitadas } = reamostrar(paraListaDeLeituras(hourly), intervalo);

  const leituras = selecionadas.map((leitura) => [
    cidade.id,
    `${leitura.horario}Z`, // o "Z" marca o horário como UTC
    leitura.temperatura,
    leitura.sensacao,
    leitura.umidade,
    leitura.vento,
    leitura.codigoTempo,
    estimarEhDia(leitura.horario, cidade.longitude),
  ]);

  return { leituras, lidas: visitadas };
}

/**
 * Monta um único INSERT com várias linhas de VALUES.
 *
 * Inserir linha a linha significa uma ida e volta de rede ao
 * Postgres por leitura — com dezenas de milhares de leituras isso
 * vira dezenas de milhares de round-trips, cada um pagando de novo
 * a latência da conexão, o parsing da query e o planejamento.
 * Um INSERT com 500 conjuntos de VALUES manda o mesmo volume de
 * dado numa fração das viagens de rede e é montado (parseado,
 * planejado) uma vez só — por isso o lote é ordens de grandeza
 * mais rápido que inserir um registro por vez.
 */
function montarInsertLote(lote) {
  const linhasSql = [];
  const valores = [];

  lote.forEach((linha, i) => {
    const base = i * linha.length;
    const placeholders = linha.map((_, j) => `$${base + j + 1}`).join(", ");
    linhasSql.push(`(${placeholders})`);
    valores.push(...linha);
  });

  const texto = `
    INSERT INTO medicoes
      (cidade_id, medida_em, temperatura, sensacao, umidade, vento, codigo_tempo, eh_dia)
    VALUES ${linhasSql.join(", ")}
    ON CONFLICT (cidade_id, medida_em) DO NOTHING
  `;

  return { texto, valores };
}

async function inserirLeituras(client, leituras) {
  let inseridas = 0;

  for (let inicio = 0; inicio < leituras.length; inicio += TAMANHO_LOTE) {
    const lote = leituras.slice(inicio, inicio + TAMANHO_LOTE);
    const { texto, valores } = montarInsertLote(lote);
    const resultado = await client.query(texto, valores);
    inseridas += resultado.rowCount;
  }

  return inseridas;
}

/**
 * Uma transação por cidade: se alguma coisa der errado no meio dos
 * lotes, o ROLLBACK desfaz só a cidade atual — as outras, já
 * commitadas, continuam valendo.
 */
async function importarCidade(cidade, dataInicio, dataFim, intervalo) {
  const dados = await buscarHistorico(cidade.latitude, cidade.longitude, dataInicio, dataFim);
  const { leituras, lidas } = montarLeituras(cidade, dados.hourly, intervalo);

  const client = await pool.connect();

  try {
    await client.query("BEGIN");
    const inseridas = await inserirLeituras(client, leituras);
    await client.query("COMMIT");

    return { lidas, inseridas, ignoradas: lidas - inseridas };
  } catch (erro) {
    await client.query("ROLLBACK");
    throw erro;
  } finally {
    client.release();
  }
}

/**
 * Importa o histórico horário da Open-Meteo para uma ou mais
 * cidades e grava em lote na tabela medicoes.
 *
 * cidadeIds=null importa todas as cidades ATIVAS — é o que o CLI
 * sem argumentos e o POST /api/importar usam. Passe uma lista de
 * ids para importar só um recorte — é o que o PATCH /ativas dispara
 * em segundo plano quando uma localidade nova é ligada.
 *
 * aoProgredir(opcional) é chamado depois de CADA cidade, sucesso ou
 * falha, com { cidadeAtual, concluidas, total, resultado } — quem
 * chama decide o que fazer (imprimir no terminal, atualizar um
 * estado de progresso em memória, etc.); esta função não sabe nem
 * precisa saber quem está ouvindo.
 */
export async function importarHistorico({
  cidadeIds = null,
  dias = 90,
  intervalo = 6,
  aoProgredir = null,
} = {}) {
  const { dataInicio, dataFim } = calcularPeriodo(dias);

  const sql = cidadeIds
    ? "SELECT id, nome, latitude, longitude FROM cidades WHERE id = ANY($1::int[]) ORDER BY nome"
    : "SELECT id, nome, latitude, longitude FROM cidades WHERE ativa = true ORDER BY nome";
  const parametros = cidadeIds ? [cidadeIds] : [];

  const { rows: cidades } = await pool.query(sql, parametros);

  const inicioExecucao = Date.now();
  const porCidade = [];
  let totalInseridas = 0;

  for (let i = 0; i < cidades.length; i++) {
    const cidade = cidades[i];
    let resultado;

    try {
      const r = await importarCidade(cidade, dataInicio, dataFim, intervalo);
      totalInseridas += r.inseridas;
      resultado = { id: cidade.id, nome: cidade.nome, lidas: r.lidas, inseridas: r.inseridas, ignoradas: r.ignoradas };
    } catch (erro) {
      resultado = { id: cidade.id, nome: cidade.nome, lidas: 0, inseridas: 0, ignoradas: 0, erro: erro.message };
    }

    porCidade.push(resultado);

    if (aoProgredir) {
      aoProgredir({ cidadeAtual: cidade.nome, concluidas: i + 1, total: cidades.length, resultado });
    }

    // Só espera se ainda tem cidade depois — não faz sentido
    // segurar 1s de graça depois da última.
    if (i < cidades.length - 1) {
      await esperar(PAUSA_ENTRE_CIDADES_MS);
    }
  }

  return { porCidade, totalInseridas, duracaoMs: Date.now() - inicioExecucao };
}
