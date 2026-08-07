// ============================================================
// App
//
// Dono de todo o estado da tela. Os componentes filhos só recebem
// props e avisam de volta por callback — nenhum estado duplicado
// lá embaixo.
// ============================================================

import { useCallback, useEffect, useRef, useState } from "react";
import {
  atualizarCidade,
  atualizarCidadesAtivas,
  buscarCidades,
  buscarSerieDiaria,
  buscarStatusColeta,
  buscarStatusImportacao,
  dispararColeta,
} from "./api.js";
import GraficoRegistro from "./componentes/GraficoRegistro.jsx";
import ListaLocalidades from "./componentes/ListaLocalidades.jsx";
import PainelLocalidades from "./componentes/PainelLocalidades.jsx";

const PERIODOS = [
  { rotulo: "7d", dias: 7 },
  { rotulo: "30d", dias: 30 },
  { rotulo: "90d", dias: 90 },
];

/** "2026-08-06T21:57:46.183Z" + agora vira "última coleta há 4 min". */
function formatarUltimaColeta(ultimaColeta, agora) {
  if (!ultimaColeta) return null;

  const minutos = Math.max(0, Math.round((agora - new Date(ultimaColeta).getTime()) / 60_000));

  if (minutos < 1) return "última coleta há menos de 1 min";
  if (minutos === 1) return "última coleta há 1 min";
  return `última coleta há ${minutos} min`;
}

export default function App() {
  const [cidades, setCidades] = useState([]);
  const [cidadesCarregando, setCidadesCarregando] = useState(true);
  const [cidadesErro, setCidadesErro] = useState(null);

  const [selecionada, setSelecionada] = useState(null);
  const [dias, setDias] = useState(30);

  const [serie, setSerie] = useState([]);
  const [serieCarregando, setSerieCarregando] = useState(false);
  const [serieErro, setSerieErro] = useState(null);

  // Incrementado pelo botão "Tentar de novo" da série. selecionada
  // e dias já disparam o efeito quando mudam; isso dá um jeito de
  // disparar de novo quando NADA mudou, só a vontade de tentar.
  const [tentativaSerie, setTentativaSerie] = useState(0);

  const [coletando, setColetando] = useState(false);
  const [ultimaColeta, setUltimaColeta] = useState(null);
  const [mensagemColeta, setMensagemColeta] = useState(null); // { erro: bool, texto }
  const [agora, setAgora] = useState(() => Date.now());
  const timeoutMensagemRef = useRef(null);

  // O script inline no index.html já aplicou o tema no <html>
  // antes do React montar — só lemos o que ele decidiu, para não
  // ter dois donos da mesma decisão.
  const [tema, setTema] = useState(
    () => document.documentElement.getAttribute("data-tema") || "claro"
  );

  // Total de capitais cadastradas (as 27), só para o "N de M ativas"
  // do cabeçalho — cidades (acima) agora só traz as ativas, então
  // esse total precisa vir de uma busca à parte.
  const [totalCapitais, setTotalCapitais] = useState(null);
  const [painelAberto, setPainelAberto] = useState(false);

  // Acompanha a importação de histórico em segundo plano (disparada
  // ao ativar localidades novas no painel). null quer dizer "nada
  // pra acompanhar agora" — é o que esconde o aviso no cabeçalho.
  const [statusImportacao, setStatusImportacao] = useState(null);

  // useCallback: se essa função fosse recriada a cada render, o
  // efeito abaixo (que a usa como dependência) rodaria em loop.
  const carregarCidades = useCallback(async () => {
    setCidadesCarregando(true);
    setCidadesErro(null);

    try {
      const lista = await buscarCidades();
      setCidades(lista);
      setSelecionada((atual) => atual ?? lista[0]?.id ?? null);
    } catch (erro) {
      setCidadesErro(erro.message);
    } finally {
      setCidadesCarregando(false);
    }
  }, []);

  // Carrega a lista de localidades uma vez, ao montar a tela.
  useEffect(() => {
    carregarCidades();
  }, [carregarCidades]);

  // Total de capitais (27), para o "N de M ativas". Não crítico —
  // se falhar, o cabeçalho só deixa de mostrar o "de M".
  useEffect(() => {
    buscarCidades({ todas: true })
      .then((lista) => setTotalCapitais(lista.length))
      .catch(() => {});
  }, []);

  // Carrega a série do gráfico sempre que a localidade ou o período
  // mudam. Precisa se proteger de condição de corrida: se o usuário
  // troca de localidade rápido, a resposta da requisição antiga pode
  // chegar DEPOIS da nova e sobrescrever a tela com dado errado.
  useEffect(() => {
    if (selecionada === null) return;

    let cancelado = false;

    async function carregar() {
      setSerieCarregando(true);
      setSerieErro(null);

      try {
        const pontos = await buscarSerieDiaria(selecionada, dias);
        if (!cancelado) setSerie(pontos);
      } catch (erro) {
        if (!cancelado) setSerieErro(erro.message);
      } finally {
        if (!cancelado) setSerieCarregando(false);
      }
    }

    carregar();

    return () => {
      cancelado = true;
    };
  }, [selecionada, dias, tentativaSerie]);

  // Estado da coleta ao abrir a tela, para o rótulo "última coleta
  // há X min" já nascer certo em vez de esperar o primeiro clique.
  useEffect(() => {
    buscarStatusColeta()
      .then((status) => setUltimaColeta(status.ultimaColeta))
      .catch(() => {}); // não crítico: sem isso só falta o rótulo
  }, []);

  // Atualiza o "há X min" sozinho, sem precisar de outro clique.
  useEffect(() => {
    const id = setInterval(() => setAgora(Date.now()), 30_000);
    return () => clearInterval(id);
  }, []);

  // Limpa o timeout da mensagem transitória se o componente
  // desmontar no meio do caminho.
  useEffect(() => {
    return () => clearTimeout(timeoutMensagemRef.current);
  }, []);

  // Enquanto há uma importação de histórico em segundo plano,
  // consulta o progresso a cada 3s. Depende só do BOOLEANO
  // emAndamento (não do objeto inteiro) — trocar de "true" pra
  // "true" com números novos não recria o intervalo, só troca a
  // condição de parada (emAndamento virar false) recria o efeito
  // e o cleanup derruba o setInterval sozinho.
  useEffect(() => {
    if (!statusImportacao?.emAndamento) return;

    let cancelado = false;

    const id = setInterval(async () => {
      try {
        const status = await buscarStatusImportacao();
        if (cancelado) return;

        if (status.emAndamento) {
          setStatusImportacao(status);
          return;
        }

        // Terminou: recarrega localidades e série ANTES de esconder
        // o aviso, senão o cartão pisca "sem leituras" por um instante.
        await carregarCidades();
        setTentativaSerie((t) => t + 1);
        if (!cancelado) setStatusImportacao(null);
      } catch {
        // Se a consulta falhar, só tenta de novo no próximo tick.
      }
    }, 3000);

    return () => {
      cancelado = true;
      clearInterval(id);
    };
  }, [statusImportacao?.emAndamento, carregarCidades]);

  // Nome "executar" (não "aoClicar"): também é chamada sozinha,
  // sem clique nenhum, depois de aplicar uma seleção de localidades.
  async function executarColeta() {
    clearTimeout(timeoutMensagemRef.current);
    setMensagemColeta(null);
    setColetando(true);

    try {
      const resultado = await dispararColeta();

      // "aviso" vem quando nenhuma localidade está ativa — não é
      // erro, mas também não é "nada novo": precisa aparecer diferente.
      const texto = resultado.aviso
        ? resultado.aviso
        : resultado.novas > 0
          ? `${resultado.novas} ${resultado.novas === 1 ? "nova leitura" : "novas leituras"}`
          : "Nada novo desde a última coleta";

      setMensagemColeta({ erro: false, texto });
      setUltimaColeta(resultado.executadaEm);
      setAgora(Date.now());

      // A coleta pode ter trazido leitura nova para a cidade
      // aberta ou mudado a última medição na lista de localidades.
      await carregarCidades();
      setTentativaSerie((t) => t + 1);
    } catch (erro) {
      let texto = erro.message;
      if (erro.status === 429) texto = `Aguarde ${erro.aguardarSegundos} segundos.`;
      if (erro.status === 409) texto = "Coleta já em andamento.";
      setMensagemColeta({ erro: true, texto });
    } finally {
      setColetando(false);
      timeoutMensagemRef.current = setTimeout(() => setMensagemColeta(null), 8000);
    }
  }

  /** Troca o tema, aplica no <html> (é o que o CSS lê) e persiste. */
  function alternarTema(novoTema) {
    setTema(novoTema);
    document.documentElement.setAttribute("data-tema", novoTema);
    localStorage.setItem("tema", novoTema);
  }

  /**
   * Atualização otimista: muda a tela na hora, sem esperar a API.
   * Se o PATCH falhar, desfaz — o usuário nunca vê um estado que
   * não foi de fato salvo no banco.
   */
  async function aoAlternarAtiva(cidadeId, novaAtiva) {
    setCidades((atual) =>
      atual.map((c) => (c.id === cidadeId ? { ...c, ativa: novaAtiva } : c))
    );

    try {
      await atualizarCidade(cidadeId, novaAtiva);
    } catch {
      setCidades((atual) =>
        atual.map((c) => (c.id === cidadeId ? { ...c, ativa: !novaAtiva } : c))
      );
    }
  }

  // useCallback: passada pro PainelLocalidades como listener do
  // evento "close" do <dialog> — precisa ser a MESMA função entre
  // renders, senão o efeito lá dentro fica removendo e recolocando
  // o listener.
  const fecharPainel = useCallback(() => setPainelAberto(false), []);

  /**
   * Chamada pelo painel quando o usuário clica "Aplicar". PATCH em
   * lote, recarrega a tela e fecha o painel — nessa ordem, e tudo
   * aguardado, porque é isso que o painel espera para parar de
   * mostrar "Aplicando…". A coleta e a importação de histórico das
   * recém-ativadas rodam por conta própria DEPOIS, sem travar esse
   * fechamento.
   */
  async function aoAplicarSelecao(ids) {
    const { cidades: atualizadas, importando } = await atualizarCidadesAtivas(ids);

    setTotalCapitais(atualizadas.length);
    setPainelAberto(false);
    await carregarCidades();

    // A API já disparou a importação de histórico dessas localidades
    // em segundo plano (ou decidiu que não precisava) — aqui só
    // começamos a acompanhar; o efeito de polling cuida do resto.
    if (importando.length > 0) {
      setStatusImportacao({ emAndamento: true, cidadeAtual: null, concluidas: 0, total: importando.length });
    }

    // Também em segundo plano: pega a leitura ATUAL das recém-
    // ativadas (o histórico, se precisar, já está sendo importado à
    // parte). Se a Open-Meteo estiver em cooldown (429) ou já tiver
    // uma coleta rodando (409), sem problema — a coleta periódica ou
    // um clique manual pegam essas cidades depois.
    executarColeta();
  }

  const cidadeSelecionada = cidades.find((c) => c.id === selecionada);
  const totalLocalidades = cidades.length;

  return (
    <div className="app">
      <header className="cabecalho">
        <div>
          <h1>Registro Climático</h1>
          <p className="cabecalho__subtitulo">
            {totalLocalidades} de {totalCapitais ?? "…"} localidades ativas · leituras acumuladas
          </p>
          {statusImportacao?.emAndamento && (
            <p className="cabecalho__importacao" role="status" aria-live="polite">
              importando histórico · {statusImportacao.concluidas} de {statusImportacao.total}
            </p>
          )}
        </div>

        <div className="cabecalho__acoes">
          <div className="seletor-periodo" role="group" aria-label="Período">
            {PERIODOS.map((periodo) => (
              <button
                key={periodo.dias}
                type="button"
                aria-pressed={dias === periodo.dias}
                onClick={() => setDias(periodo.dias)}
              >
                {periodo.rotulo}
              </button>
            ))}
          </div>

          <div className="seletor-tema" role="group" aria-label="Tema">
            <button
              type="button"
              aria-pressed={tema === "claro"}
              aria-label="Tema claro"
              onClick={() => alternarTema("claro")}
            >
              CLA
            </button>
            <button
              type="button"
              aria-pressed={tema === "escuro"}
              aria-label="Tema escuro"
              onClick={() => alternarTema("escuro")}
            >
              ESC
            </button>
          </div>

          <button
            type="button"
            className="coleta__botao"
            onClick={() => setPainelAberto(true)}
          >
            Escolher localidades
          </button>

          <div className="coleta">
            <button
              type="button"
              className="coleta__botao"
              onClick={executarColeta}
              disabled={coletando}
            >
              {coletando ? "Coletando…" : "Coletar agora"}
            </button>
            <p
              className={`coleta__status ${mensagemColeta?.erro ? "coleta__status--erro" : ""}`}
              role="status"
              aria-live="polite"
            >
              {mensagemColeta?.texto || formatarUltimaColeta(ultimaColeta, agora)}
            </p>
          </div>
        </div>
      </header>

      <PainelLocalidades
        aberto={painelAberto}
        aoFechar={fecharPainel}
        aoAplicar={aoAplicarSelecao}
      />

      <GraficoRegistro
        dados={serie}
        carregando={serieCarregando || (cidadesCarregando && selecionada === null)}
        erro={serieErro}
        nomeCidade={cidadeSelecionada?.nome}
        aoTentarNovamente={() => setTentativaSerie((t) => t + 1)}
        tema={tema}
      />

      {cidadesErro ? (
        <div className="estado">
          <p>{cidadesErro} Confira se a API está rodando na porta 3001.</p>
          <button className="estado__botao" onClick={carregarCidades}>
            Tentar de novo
          </button>
        </div>
      ) : (
        <ListaLocalidades
          cidades={cidades}
          selecionada={selecionada}
          onSelecionar={setSelecionada}
          onAlternarAtiva={aoAlternarAtiva}
        />
      )}
    </div>
  );
}
