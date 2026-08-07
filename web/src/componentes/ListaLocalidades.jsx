// ============================================================
// ListaLocalidades
//
// Grade de cartões, um por cidade. Cada cartão é um botão real
// (semântica de seleção única, igual um grupo de rádio) que avisa
// o App.jsx via callback quando é clicado.
// ============================================================

import { formatarCoordenadas } from "../util/coordenadas.js";
import { agruparPorRegiao } from "../util/agrupamento.js";

/*
 * O cartão precisa de DOIS controles independentes: selecionar a
 * localidade (mostra o histórico dela no gráfico) e ligar/desligar
 * a coleta. Os dois são botões de verdade — o card virou <article>
 * em vez de <button> porque botão dentro de botão é HTML inválido.
 */
function CartaoLocalidade({ cidade, selecionada, onSelecionar, onAlternarAtiva }) {
  const pressionado = cidade.id === selecionada;

  const classes = [
    "cartao-localidade",
    pressionado && "cartao-localidade--selecionada",
    !cidade.ativa && "cartao-localidade--inativa",
  ].filter(Boolean).join(" ");

  return (
    <li>
      <article className={classes}>
        <button
          type="button"
          className="cartao-localidade__ativa"
          role="switch"
          aria-checked={cidade.ativa}
          aria-label={cidade.ativa ? `Desativar coleta em ${cidade.nome}` : `Ativar coleta em ${cidade.nome}`}
          title={cidade.ativa ? "Localidade ativa — clique para desativar" : "Localidade inativa — clique para ativar"}
          onClick={() => onAlternarAtiva(cidade.id, !cidade.ativa)}
        />

        <button
          type="button"
          className="cartao-localidade__selecionar"
          aria-pressed={pressionado}
          onClick={() => onSelecionar(cidade.id)}
        >
          <div className="cartao-localidade__topo">
            <span className="cartao-localidade__nome">{cidade.nome}</span>
          </div>
          <p className="cartao-localidade__coordenadas">
            {formatarCoordenadas(cidade.latitude, cidade.longitude)}
          </p>

          {cidade.temperatura === null ? (
            <p className="cartao-localidade__sem-dados">aguardando primeira leitura</p>
          ) : (
            <div className="cartao-localidade__corpo">
              <span className="cartao-localidade__temperatura">
                {cidade.temperatura.toFixed(1)}
                <small>°C</small>
              </span>
              <span className="cartao-localidade__detalhes">
                <span>{cidade.umidade}% umid.</span>
                <br />
                <span>{cidade.vento} km/h</span>
              </span>
            </div>
          )}
        </button>
      </article>
    </li>
  );
}

export default function ListaLocalidades({ cidades, selecionada, onSelecionar, onAlternarAtiva }) {
  const grupos = agruparPorRegiao(cidades);

  return (
    <section className="secao-localidades">
      <h2 className="secao__titulo">Localidades</h2>
      {grupos.map((grupo) => (
        <div className="grupo-regiao" key={grupo.regiao}>
          <h3 className="secao__titulo">{grupo.regiao}</h3>
          <ul className="lista-localidades">
            {grupo.cidades.map((cidade) => (
              <CartaoLocalidade
                key={cidade.id}
                cidade={cidade}
                selecionada={selecionada}
                onSelecionar={onSelecionar}
                onAlternarAtiva={onAlternarAtiva}
              />
            ))}
          </ul>
        </div>
      ))}
    </section>
  );
}
