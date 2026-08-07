// ============================================================
// GraficoRegistro
//
// O "herói" da tela: gráfico da série diária de uma localidade.
// Não recebe estado próprio — só props. Quem decide o que
// carregar é o App.jsx.
// ============================================================

import { useEffect, useState } from "react";
import {
  ComposedChart,
  Area,
  Line,
  CartesianGrid,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
} from "recharts";

/**
 * O Recharts precisa das cores como string de verdade (hex/rgb) —
 * "var(--traco)" não é confiável para tudo que ele faz por baixo
 * dos panos (cálculo de opacidade do dot ativo, etc.), então lemos
 * o valor JÁ RESOLVIDO da variável CSS em vez de repassar var(...).
 */
function lerCoresDoTema() {
  const estilo = getComputedStyle(document.documentElement);
  const ler = (nome) => estilo.getPropertyValue(nome).trim();

  return {
    grade: ler("--grade"),
    tintaFraca: ler("--tinta-fraca"),
    traco: ler("--traco"),
    quente: ler("--quente"),
    frio: ler("--frio"),
  };
}

/**
 * "2026-08-05" (ou com horário embutido) vira "05/08".
 * Usa métodos UTC para não sofrer com o fuso horário do
 * navegador empurrando a data um dia para trás.
 */
function formatarDataCurta(valor) {
  const data = new Date(valor);
  const dia = String(data.getUTCDate()).padStart(2, "0");
  const mes = String(data.getUTCMonth() + 1).padStart(2, "0");
  return `${dia}/${mes}`;
}

function TooltipRegistro({ active, payload, label }) {
  if (!active || !payload || payload.length === 0) return null;

  const ponto = payload[0].payload;

  return (
    <div className="grafico-tooltip">
      <div className="grafico-tooltip__data">{formatarDataCurta(label)}</div>
      <div className="grafico-tooltip__linha grafico-tooltip__linha--maxima">
        <span>máx</span>
        <span>{ponto.maxima?.toFixed(1)}°</span>
      </div>
      <div className="grafico-tooltip__linha grafico-tooltip__linha--media">
        <span>média</span>
        <span>{ponto.media?.toFixed(1)}°</span>
      </div>
      <div className="grafico-tooltip__linha grafico-tooltip__linha--minima">
        <span>mín</span>
        <span>{ponto.minima?.toFixed(1)}°</span>
      </div>
    </div>
  );
}

function EstadoCarregando() {
  return (
    <div className="estado">
      <p className="estado__eyebrow">Registrando</p>
      <div className="pena" role="status" aria-live="polite">
        <span className="sr-only">Carregando leituras…</span>
      </div>
    </div>
  );
}

function EstadoErro({ mensagem, aoTentarNovamente }) {
  return (
    <div className="estado">
      <p>
        {mensagem || "Não foi possível carregar as leituras."} Confira se a
        API está rodando na porta 3001.
      </p>
      <button className="estado__botao" onClick={aoTentarNovamente}>
        Tentar de novo
      </button>
    </div>
  );
}

function EstadoVazio() {
  return (
    <div className="estado">
      <p>Sem leituras nesse período. Rode npm run coletar algumas vezes.</p>
    </div>
  );
}

export default function GraficoRegistro({
  dados,
  carregando,
  erro,
  nomeCidade,
  aoTentarNovamente,
  tema,
}) {
  // Lido de forma síncrona no useState (sem esperar o efeito) para
  // o primeiro render já sair colorido, e recalculado sempre que o
  // tema muda — a troca de data-tema no <html> não recoloriza estas
  // strings sozinha, então precisamos ler de novo explicitamente.
  const [cores, setCores] = useState(lerCoresDoTema);

  useEffect(() => {
    setCores(lerCoresDoTema());
  }, [tema]);

  let conteudo;

  if (carregando) {
    conteudo = <EstadoCarregando />;
  } else if (erro) {
    conteudo = (
      <EstadoErro mensagem={erro} aoTentarNovamente={aoTentarNovamente} />
    );
  } else if (!dados || dados.length === 0) {
    conteudo = <EstadoVazio />;
  } else {
    conteudo = (
      <ResponsiveContainer width="100%" height={340}>
        <ComposedChart data={dados} margin={{ top: 8, right: 16, left: 0, bottom: 0 }}>
          <CartesianGrid stroke={cores.grade} vertical={false} />
          <XAxis
            dataKey="dia"
            tickFormatter={formatarDataCurta}
            tick={{ fontFamily: "var(--fonte-mono)", fontSize: 10, fill: cores.tintaFraca }}
            axisLine={{ stroke: cores.grade }}
            tickLine={{ stroke: cores.grade }}
          />
          <YAxis
            domain={["dataMin - 2", "dataMax + 2"]}
            tick={{ fontFamily: "var(--fonte-mono)", fontSize: 10, fill: cores.tintaFraca }}
            axisLine={{ stroke: cores.grade }}
            tickLine={{ stroke: cores.grade }}
            width={34}
          />
          <Tooltip content={<TooltipRegistro />} />
          <Area
            dataKey={(ponto) => [ponto.minima, ponto.maxima]}
            stroke="none"
            fill={cores.frio}
            fillOpacity={0.18}
            isAnimationActive={false}
          />
          <Line
            dataKey="media"
            stroke={cores.traco}
            strokeWidth={2}
            dot={{ r: 2, fill: cores.traco, strokeWidth: 0 }}
            activeDot={{ r: 4 }}
            isAnimationActive={false}
          />
          <Line
            dataKey="maxima"
            stroke={cores.quente}
            strokeWidth={1}
            strokeDasharray="4 3"
            dot={false}
            isAnimationActive={false}
          />
        </ComposedChart>
      </ResponsiveContainer>
    );
  }

  return (
    <section className="painel-grafico" aria-label="Gráfico de registro climático">
      <p className="painel-grafico__titulo">{nomeCidade || "—"}</p>
      <div className="painel-grafico__legenda">
        <span className="chave--maxima">
          <i />
          máxima
        </span>
        <span className="chave--media">
          <i />
          média
        </span>
        <span className="chave--faixa">
          <i />
          faixa do dia
        </span>
      </div>
      {conteudo}
    </section>
  );
}
