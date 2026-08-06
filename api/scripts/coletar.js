// ============================================================
// Coletor
//
// Lê as cidades cadastradas no banco, busca o clima atual de
// cada uma na Open-Meteo e grava o resultado na tabela medicoes.
//
// Rode com:  npm run coletar
// ============================================================

import { pool } from "../db/pool.js";

/**
 * Busca o clima atual de uma coordenada.
 *
 * Pedimos timezone=UTC de propósito: assim todas as cidades
 * gravam o horário no mesmo fuso e dá para comparar entre elas.
 * A conversão para o fuso local é problema do frontend.
 */
async function buscarClima(latitude, longitude) {
  const url = "https://api.open-meteo.com/v1/forecast"
    + `?latitude=${latitude}`
    + `&longitude=${longitude}`
    + "&current=temperature_2m,apparent_temperature,relative_humidity_2m,"
    + "wind_speed_10m,weather_code,is_day"
    + "&timezone=UTC";

  const resposta = await fetch(url);

  if (!resposta.ok) {
    throw new Error(`API respondeu ${resposta.status}`);
  }

  return await resposta.json();
}

/**
 * Grava uma medição no banco.
 *
 * Repare nos $1, $2, $3... Eles são "parâmetros": a gente manda
 * o SQL e os valores separadamente, e o driver cuida de juntar
 * com segurança. Nunca monte SQL concatenando string com o
 * valor direto — é assim que nasce SQL injection.
 */
async function salvarMedicao(cidadeId, clima) {
  const agora = clima.current;

  const sql = `
    INSERT INTO medicoes
      (cidade_id, medida_em, temperatura, sensacao, umidade, vento, codigo_tempo, eh_dia)
    VALUES
      ($1, $2, $3, $4, $5, $6, $7, $8)
    ON CONFLICT (cidade_id, medida_em) DO NOTHING
    RETURNING id
  `;

  const valores = [
    cidadeId,
    agora.time + "Z", // o "Z" marca o horário como UTC
    agora.temperature_2m,
    agora.apparent_temperature,
    agora.relative_humidity_2m,
    agora.wind_speed_10m,
    agora.weather_code,
    agora.is_day === 1
  ];

  const resultado = await pool.query(sql, valores);

  // Se o ON CONFLICT descartou a linha, não volta nenhum id.
  // Ou seja: rowCount 0 significa "essa medição já existia".
  return resultado.rowCount > 0;
}

/**
 * Roda a coleta para todas as cidades cadastradas.
 */
async function coletar() {
  console.log("Iniciando coleta…\n");

  const { rows: cidades } = await pool.query(
    "SELECT id, nome, latitude, longitude FROM cidades ORDER BY nome"
  );

  if (cidades.length === 0) {
    console.log("Nenhuma cidade cadastrada. Rode o schema.sql primeiro.");
    return;
  }

  let novas = 0;
  let repetidas = 0;
  let falhas = 0;

  for (const cidade of cidades) {
    try {
      const clima = await buscarClima(cidade.latitude, cidade.longitude);
      const gravou = await salvarMedicao(cidade.id, clima);

      const temp = Math.round(clima.current.temperature_2m);

      if (gravou) {
        novas++;
        console.log(`  ${cidade.nome.padEnd(14)} ${temp}°C  gravado`);
      } else {
        repetidas++;
        console.log(`  ${cidade.nome.padEnd(14)} ${temp}°C  já existia`);
      }

    } catch (erro) {
      // Uma cidade falhar não pode derrubar a coleta inteira
      falhas++;
      console.error(`  ${cidade.nome.padEnd(14)} ERRO: ${erro.message}`);
    }
  }

  console.log(`\n${novas} novas, ${repetidas} repetidas, ${falhas} falhas.`);
}

// Executa e fecha o pool no final, senão o script fica pendurado
coletar()
  .catch((erro) => {
    console.error("\nFalha geral na coleta:", erro.message);
    process.exitCode = 1;
  })
  .finally(() => pool.end());
