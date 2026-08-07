// ============================================================
// Agrupamento por região
// ============================================================

/**
 * Agrupa as cidades por região, sem mexer na ordem em que elas
 * chegam — quem decide a ordem é a API (ORDER BY c.ordem, c.nome),
 * nunca o alfabeto. reduce() só junta quem já está vizinho; a
 * ordem dos GRUPOS no resultado é a ordem em que cada região
 * aparece pela primeira vez na lista de entrada.
 */
export function agruparPorRegiao(cidades) {
  return cidades.reduce((grupos, cidade) => {
    let grupo = grupos.find((g) => g.regiao === cidade.regiao);

    if (!grupo) {
      grupo = { regiao: cidade.regiao, cidades: [] };
      grupos.push(grupo);
    }

    grupo.cidades.push(cidade);
    return grupos;
  }, []);
}
