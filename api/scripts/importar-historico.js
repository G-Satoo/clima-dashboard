// ============================================================
// CLI da importação de histórico
//
// A lógica mora em src/servicos/importador.js — este script só
// chama, imprime o progresso conforme cada cidade termina e
// resume o resultado no fim.
//
// Rode com:
//   npm run importar -- --dias=90
//   npm run importar -- --dias=90 --intervalo=3
// ============================================================

import { pool } from "../db/pool.js";
import { importarHistorico } from "../src/servicos/importador.js";

/** "--dias=90" vira { dias: "90" }. Flags sem "=" são ignoradas. */
function analisarArgumentos(argv) {
  const args = {};

  for (const item of argv) {
    const match = item.match(/^--([\w-]+)=(.*)$/);
    if (match) args[match[1]] = match[2];
  }

  return args;
}

async function main() {
  const args = analisarArgumentos(process.argv.slice(2));
  const dias = args.dias ? Number(args.dias) : 90;
  const intervalo = args.intervalo ? Number(args.intervalo) : 6;

  console.log(`Importando histórico dos últimos ${dias} dias, a cada ${intervalo}h.\n`);

  const resultado = await importarHistorico({
    dias,
    intervalo,
    aoProgredir: ({ resultado: r }) => {
      if (r.erro) {
        console.error(`  ${r.nome.padEnd(16)} ERRO: ${r.erro}`);
        return;
      }

      const ignoradasTexto = r.ignoradas > 0 ? `, ${r.ignoradas} ignoradas` : "";
      console.log(`  ${r.nome.padEnd(16)} ${r.lidas} lidas, ${r.inseridas} inseridas${ignoradasTexto}`);
    },
  });

  const totalLidas = resultado.porCidade.reduce((soma, c) => soma + c.lidas, 0);
  const totalIgnoradas = resultado.porCidade.reduce((soma, c) => soma + c.ignoradas, 0);
  const falhas = resultado.porCidade.filter((c) => c.erro).length;
  const segundos = (resultado.duracaoMs / 1000).toFixed(1);

  console.log(
    `\nTotal: ${totalLidas} lidas, ${resultado.totalInseridas} inseridas, ${totalIgnoradas} ignoradas` +
    (falhas > 0 ? `, ${falhas} cidades com falha` : "") +
    ` — ${segundos}s.`
  );
}

main()
  .catch((erro) => {
    console.error("\nFalha geral na importação:", erro.message);
    process.exitCode = 1;
  })
  .finally(() => pool.end());
