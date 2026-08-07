// ============================================================
// PainelLocalidades
//
// Escolhe, entre as 27 capitais, quais ficam ativas. A seleção
// fica em estado LOCAL enquanto o painel está aberto — só vira
// PATCH de verdade quando o usuário aplica; Cancelar (ou Esc)
// descarta tudo sem tocar no banco.
//
// <dialog> nativo dá foco preso e fechar com Esc de graça. Só
// trocamos o backdrop escuro padrão por um véu na paleta do tema,
// para não virar um modal com overlay escuro.
// ============================================================

import { useEffect, useRef, useState } from "react";
import { buscarCidades } from "../api.js";
import { agruparPorRegiao } from "../util/agrupamento.js";

export default function PainelLocalidades({ aberto, aoFechar, aoAplicar }) {
  const dialogRef = useRef(null);

  const [cidades, setCidades] = useState([]);
  const [carregando, setCarregando] = useState(false);
  const [erroCarregar, setErroCarregar] = useState(null);
  const [selecionados, setSelecionados] = useState(() => new Set());
  const [aplicando, setAplicando] = useState(false);
  const [erroAplicar, setErroAplicar] = useState(null);

  // showModal()/close() são métodos imperativos do <dialog>, não
  // props — este efeito é a ponte entre o "aberto" controlado (que
  // vive no App.jsx) e o elemento de verdade.
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (aberto && !dialog.open) {
      dialog.showModal();
    } else if (!aberto && dialog.open) {
      dialog.close();
    }
  }, [aberto]);

  // Esc (ou qualquer jeito nativo de fechar) dispara o evento
  // "close" do dialog — escutamos para o App.jsx saber que fechou.
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    dialog.addEventListener("close", aoFechar);
    return () => dialog.removeEventListener("close", aoFechar);
  }, [aoFechar]);

  // Toda vez que abre, busca as 27 de novo — ativa pode ter mudado
  // por fora desde a última vez — e reseta a seleção local a partir
  // do que está de fato no banco.
  useEffect(() => {
    if (!aberto) return;

    let cancelado = false;
    setCarregando(true);
    setErroCarregar(null);
    setErroAplicar(null);

    buscarCidades({ todas: true })
      .then((lista) => {
        if (cancelado) return;
        setCidades(lista);
        setSelecionados(new Set(lista.filter((c) => c.ativa).map((c) => c.id)));
      })
      .catch((erro) => {
        if (!cancelado) setErroCarregar(erro.message);
      })
      .finally(() => {
        if (!cancelado) setCarregando(false);
      });

    return () => {
      cancelado = true;
    };
  }, [aberto]);

  function alternar(id) {
    setSelecionados((atual) => {
      const proximo = new Set(atual);
      if (proximo.has(id)) proximo.delete(id);
      else proximo.add(id);
      return proximo;
    });
  }

  function alternarRegiao(cidadesDaRegiao, marcarTodas) {
    setSelecionados((atual) => {
      const proximo = new Set(atual);
      cidadesDaRegiao.forEach((c) => {
        if (marcarTodas) proximo.add(c.id);
        else proximo.delete(c.id);
      });
      return proximo;
    });
  }

  async function aoClicarAplicar() {
    if (selecionados.size === 0) return;

    setAplicando(true);
    setErroAplicar(null);

    try {
      await aoAplicar([...selecionados]);
    } catch (erro) {
      setErroAplicar(erro.message);
    } finally {
      setAplicando(false);
    }
  }

  const grupos = agruparPorRegiao(cidades);

  return (
    <dialog ref={dialogRef} className="painel-selecao" aria-labelledby="painel-selecao-titulo">
      <div className="painel-selecao__cabecalho">
        <div>
          <h2 id="painel-selecao-titulo">Escolher localidades</h2>
          <p className="painel-selecao__contador">
            {selecionados.size} de {cidades.length || 27} selecionadas
          </p>
        </div>
        <button
          type="button"
          className="painel-selecao__fechar"
          aria-label="Fechar"
          onClick={aoFechar}
        >
          ×
        </button>
      </div>

      <div className="painel-selecao__corpo">
        {carregando ? (
          <p className="painel-selecao__mensagem">Carregando capitais…</p>
        ) : erroCarregar ? (
          <p className="painel-selecao__mensagem painel-selecao__mensagem--erro">
            {erroCarregar}
          </p>
        ) : (
          grupos.map((grupo) => {
            const todasMarcadas = grupo.cidades.every((c) => selecionados.has(c.id));

            return (
              <div className="painel-selecao__regiao" key={grupo.regiao}>
                <div className="painel-selecao__regiao-cabecalho">
                  <h3>{grupo.regiao}</h3>
                  <button
                    type="button"
                    className="painel-selecao__marcar-todas"
                    onClick={() => alternarRegiao(grupo.cidades, !todasMarcadas)}
                  >
                    {todasMarcadas ? "desmarcar todas" : "marcar todas"}
                  </button>
                </div>

                <ul className="painel-selecao__lista">
                  {grupo.cidades.map((cidade) => {
                    const marcada = selecionados.has(cidade.id);

                    return (
                      <li key={cidade.id}>
                        <button
                          type="button"
                          className="painel-selecao__linha"
                          role="checkbox"
                          aria-checked={marcada}
                          onClick={() => alternar(cidade.id)}
                        >
                          <span className="painel-selecao__quadrado" aria-hidden="true" />
                          <span className="painel-selecao__uf">{cidade.uf}</span>
                          <span className="painel-selecao__capital">{cidade.nome}</span>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </div>
            );
          })
        )}
      </div>

      <div className="painel-selecao__rodape">
        <p className="painel-selecao__aviso">
          Localidades novas importam 90 dias de histórico, o que leva alguns segundos.
        </p>

        {erroAplicar ? (
          <p className="painel-selecao__erro">{erroAplicar}</p>
        ) : selecionados.size === 0 ? (
          <p className="painel-selecao__erro">Selecione ao menos uma localidade.</p>
        ) : null}

        <div className="painel-selecao__botoes">
          <button type="button" className="painel-selecao__cancelar" onClick={aoFechar}>
            Cancelar
          </button>
          <button
            type="button"
            className="painel-selecao__aplicar"
            onClick={aoClicarAplicar}
            disabled={selecionados.size === 0 || aplicando}
          >
            {aplicando ? "Aplicando…" : "Aplicar"}
          </button>
        </div>
      </div>
    </dialog>
  );
}
