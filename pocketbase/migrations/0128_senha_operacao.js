migrate(
  (app) => {
    // Define senha conhecida no usuário de operação, para exercitar a rota de
    // chat dos agentes da Equipe Bônus.
    //
    // A 0127 criou o usuário com senha aleatória descartada — correta para
    // segurança, inútil para um teste que precisa autenticar.
    //
    // ESTA SENHA É DE OPERAÇÃO, não de produção sensível: o usuário é de teste,
    // role `patient`, sem vínculo com paciente real. Deve ser trocada pelo dono
    // quando o V MED entrar em operação, e este arquivo removido depois.
    const users = app.findCollectionByNameOrId('_pb_users_auth_')
    const email = 'operacao@vmedbrasil.com.br'

    let u = null
    try {
      u = app.findAuthRecordByEmail('_pb_users_auth_', email)
    } catch (_) {
      return
    }

    u.setPassword('VmedOper2026!')
    u.setVerified(true)
    app.save(u)
  },
  () => {
    // down: nada — a próxima migração ou o dono redefine.
  },
)
