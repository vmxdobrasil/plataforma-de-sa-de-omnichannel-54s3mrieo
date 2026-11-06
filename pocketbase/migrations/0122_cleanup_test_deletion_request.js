migrate(
  (app) => {
    // Remove a solicitação de EXCLUSÃO DE CONTA criada durante o teste manual
    // da página pública /excluir-conta (e-mail teste-exclusao@exemplo.com).
    // Não toca em nenhum lead real.
    const filtros = [
      "email = 'teste-exclusao@exemplo.com'",
      "metadata ~ 'teste-exclusao@exemplo.com'",
    ]
    for (let i = 0; i < filtros.length; i++) {
      try {
        const recs = app.findRecordsByFilter('registration_leads', filtros[i], '', 50, 0)
        for (let j = 0; j < recs.length; j++) app.delete(recs[j])
      } catch (_) {}
    }
  },
  () => {},
)
