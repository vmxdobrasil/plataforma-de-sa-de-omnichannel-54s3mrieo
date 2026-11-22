migrate(
  (app) => {
    // Usuário de operação, para exercitar os agentes da Equipe Bônus.
    //
    // Por que existe: a rota /backend/v1/equipe-bonus/chat exige `e.auth`, e a
    // coleção `users` do V MED estava vazia (0 registros) com createRule nula —
    // ou seja, ninguém conseguia entrar e nenhum agente podia ser chamado.
    //
    // A senha NÃO fica no repositório: nasce aleatória e é trocada pelo dono no
    // primeiro acesso, pelo fluxo de recuperação.
    const users = app.findCollectionByNameOrId('_pb_users_auth_')
    const email = 'operacao@vmedbrasil.com.br'

    try {
      app.findAuthRecordByEmail('_pb_users_auth_', email)
      return
    } catch (_) {
      // ainda não existe: cria abaixo
    }

    const u = new Record(users)
    u.setEmail(email)
    u.setPassword($security.randomString(32))
    u.setVerified(true)
    u.set('name', 'Operação V MED')
    // `role` é SelectField obrigatório em `users` (values: patient | professional,
    // definido na 0001). Sem ele o PocketBase rejeita o registro com
    // "role: cannot be blank".
    u.set('role', 'patient')
    app.save(u)
  },
  (app) => {
    // down: remove o usuário de operação.
    try {
      const u = app.findAuthRecordByEmail('_pb_users_auth_', 'operacao@vmedbrasil.com.br')
      app.delete(u)
    } catch (_) {
      // não existia
    }
  },
)
