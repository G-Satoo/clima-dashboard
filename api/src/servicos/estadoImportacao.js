// ============================================================
// Estado compartilhado da importação de histórico
//
// Mesma ideia do estadoColeta.js: uma trava em memória para nunca
// rodar duas importações ao mesmo tempo — cada uma já faz dezenas
// de chamadas à Open-Meteo, rodar duas juntas só dobra o risco de
// 429. Guardamos aqui também o progresso (cidade atual, quantas já
// terminaram) para o GET /api/importacao/status responder na hora,
// sem esperar o fim.
//
// Fica em memória mesmo — persistir isso em tabela seria o certo
// numa API que precisa sobreviver a reinícios ou rodar em mais de
// um processo, mas aqui é complexidade sem retorno: é um painel
// local, um processo Node só, e se o servidor cair no meio o
// usuário só clica de novo.
// ============================================================

let emAndamento = false;
let cidadeAtual = null; // string | null
let concluidas = 0;
let total = 0;
let ultimoResultado = null; // o retorno de importarHistorico(), ou { erro }

export function estaEmAndamento() {
  return emAndamento;
}

export function obterStatus() {
  return { emAndamento, cidadeAtual, concluidas, total, ultimoResultado };
}

/**
 * Tenta pegar a trava. Devolve false se já tinha uma importação em
 * andamento — quem chamou não deve disparar outra por cima.
 */
export function iniciar(totalCidades) {
  if (emAndamento) return false;

  emAndamento = true;
  cidadeAtual = null;
  concluidas = 0;
  total = totalCidades;
  return true;
}

export function progredir(nomeCidade, concluidasAgora) {
  cidadeAtual = nomeCidade;
  concluidas = concluidasAgora;
}

export function finalizar(resultado) {
  emAndamento = false;
  cidadeAtual = null;
  ultimoResultado = resultado;
}

export function falhou(erro) {
  emAndamento = false;
  cidadeAtual = null;
  ultimoResultado = { erro: erro.message };
}
