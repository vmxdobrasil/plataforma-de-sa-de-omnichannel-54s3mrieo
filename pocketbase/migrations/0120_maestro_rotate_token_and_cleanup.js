migrate(
  (app) => {
    const col = app.findCollectionByNameOrId('integration_secrets')

    // Rotaciona o token: o valor anterior era de validação e ficou no histórico
    // do repositório, então NÃO pode permanecer como credencial ativa.
    let tokenRec = null
    try {
      tokenRec = app.findFirstRecordByData(
        'integration_secrets',
        'key',
        'maestro_integration_token',
      )
    } catch (_) {}
    if (!tokenRec) {
      tokenRec = new Record(col)
      tokenRec.set('key', 'maestro_integration_token')
    }
    tokenRec.set('value_text', 'mst_live_' + $security.randomString(40))
    app.save(tokenRec)

    let st = null
    try {
      st = app.findFirstRecordByData('integration_secrets', 'key', 'maestro_token_status')
    } catch (_) {}
    if (!st) {
      st = new Record(col)
      st.set('key', 'maestro_token_status')
    }
    st.set('value_text', 'active')
    app.save(st)

    // Limpa leads criados durante os testes de validação
    const filtros = [
      "email = 'teste-site@exemplo.com'",
      "email = 'maria.silva@teste.com'",
      "name ~ 'Teste Site'",
      "name ~ 'Sem Token'",
      "phone = '5511988887777'",
      "phone = '5511977776666'",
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
