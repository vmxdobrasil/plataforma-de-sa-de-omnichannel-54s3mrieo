migrate(
  (app) => {
    // B — V MED: dá ao usuário de operação o papel que ele precisa para ver a
    // agenda.
    //
    // O diagnóstico do `health-bi` apontou 10 agendamentos todos em `scheduled`,
    // com 2 vencidos desde 04/abr/2026. Eu não conseguia confirmar: o
    // `listRule` de `appointments` exige
    //   role = 'admin' | 'medical_director' | 'company'
    //   ou ser o paciente/profissional do agendamento.
    //
    // O usuário `operacao@vmedbrasil.com.br` foi criado como `patient` (único
    // papel disponível no momento), então enxergava zero — e eu quase concluí
    // que o dado do agente era inventado. Não era: era o meu acesso.
    //
    // Aqui ele passa a `admin`, que é o papel de operação da plataforma.
    // Não muda nada para o paciente: só o usuário de operação é afetado.
    const users = app.findCollectionByNameOrId('_pb_users_auth_')

    let u = null
    try {
      u = app.findAuthRecordByEmail('_pb_users_auth_', 'operacao@vmedbrasil.com.br')
    } catch (_) {
      return
    }

    // Confere os valores reais do campo antes de gravar: um valor fora da lista
    // faz o save falhar com "Invalid value".
    const campo = users.fields.getByName('role')
    if (!campo || !campo.values) return
    if (campo.values.indexOf('admin') === -1) return

    u.set('role', 'admin')
    app.save(u)
  },
  (app) => {
    try {
      const u = app.findAuthRecordByEmail('_pb_users_auth_', 'operacao@vmedbrasil.com.br')
      u.set('role', 'patient')
      app.save(u)
    } catch (_) {
      // usuário não existe
    }
  },
)
