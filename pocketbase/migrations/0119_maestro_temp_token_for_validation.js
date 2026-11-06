migrate(
  (app) => {
    // Token temporário para validar a integração ponta a ponta.
    // A migração seguinte rotaciona para um valor aleatório que NÃO fica no repo.
    const col = app.findCollectionByNameOrId('integration_secrets')
    let rec = null
    try {
      rec = app.findFirstRecordByData('integration_secrets', 'key', 'maestro_integration_token')
    } catch (_) {}
    if (!rec) {
      rec = new Record(col)
      rec.set('key', 'maestro_integration_token')
    }
    rec.set('value_text', 'mst_live_TESTEVALIDACAO0123456789abcdef')
    app.save(rec)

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
  },
  () => {},
)
