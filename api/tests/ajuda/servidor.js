// ============================================================
// Sobe o app Express numa porta efêmera (0 = o SO escolhe uma
// porta livre), para os testes de rota baterem com fetch de
// verdade sem disputar a porta 3001 do servidor de dev.
// ============================================================

export function iniciarServidorDeTeste(app) {
  return new Promise((resolve) => {
    const servidor = app.listen(0, () => {
      const { port } = servidor.address();
      resolve({ servidor, url: `http://127.0.0.1:${port}` });
    });
  });
}

export function pararServidorDeTeste(servidor) {
  return new Promise((resolve) => servidor.close(resolve));
}
