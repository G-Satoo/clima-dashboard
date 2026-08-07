// ============================================================
// Estado compartilhado da coleta
//
// POST /api/coletar (rotas/coleta.js) e o agendador (agendador.js)
// disputam o mesmo recurso: a API da Open-Meteo. Este módulo é o
// único dono da trava e do histórico, para que os dois nunca
// rodem ao mesmo tempo nem furem o intervalo mínimo entre coletas.
//
// A trava em si é criarTravaColeta() — uma fábrica, não um estado
// solto no módulo — para os testes poderem criar uma instância
// nova e isolada em vez de disputar o mesmo singleton que o
// servidor usa. O resto do projeto continua importando as funções
// soltas abaixo, que são só a trava singleton de sempre.
// ============================================================

export const INTERVALO_MINIMO_MANUAL_SEGUNDOS = 60;

export function criarTravaColeta() {
  let emAndamento = false;
  let ultimaColeta = null; // Date | null
  let proximaColeta = null; // Date | null — definida pelo agendador

  return {
    estaEmAndamento() {
      return emAndamento;
    },

    obterUltimaColeta() {
      return ultimaColeta;
    },

    obterProximaColeta() {
      return proximaColeta;
    },

    definirProximaColeta(data) {
      proximaColeta = data;
    },

    /**
     * Quanto tempo (em segundos) desde a última coleta concluída.
     * Infinity quando ainda não rodou nenhuma — assim a checagem de
     * "passou do intervalo mínimo" já dá certo sem caso especial.
     */
    segundosDesdeUltimaColeta() {
      if (!ultimaColeta) return Infinity;
      return (Date.now() - ultimaColeta.getTime()) / 1000;
    },

    /**
     * Tenta pegar a trava. Devolve false se já tinha uma coleta em
     * andamento — quem chamou não deve prosseguir.
     */
    iniciar() {
      if (emAndamento) return false;
      emAndamento = true;
      return true;
    },

    /**
     * Marca a coleta como concluída com sucesso e solta a trava.
     *
     * O resumo de "nenhuma localidade ativa" não tem executadaEm
     * (não chegou a chamar a Open-Meteo) — cai no `?? new Date()`
     * para não apagar o "última coleta" com undefined.
     */
    finalizar(resultado) {
      emAndamento = false;
      ultimaColeta = resultado.executadaEm ?? new Date();
    },

    /** Solta a trava depois de uma falha, sem atualizar ultimaColeta. */
    falhou() {
      emAndamento = false;
    },
  };
}

const travaSingleton = criarTravaColeta();

export const estaEmAndamento = travaSingleton.estaEmAndamento;
export const obterUltimaColeta = travaSingleton.obterUltimaColeta;
export const obterProximaColeta = travaSingleton.obterProximaColeta;
export const definirProximaColeta = travaSingleton.definirProximaColeta;
export const segundosDesdeUltimaColeta = travaSingleton.segundosDesdeUltimaColeta;
export const iniciar = travaSingleton.iniciar;
export const finalizar = travaSingleton.finalizar;
export const falhou = travaSingleton.falhou;
