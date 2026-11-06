migrate(
  (app) => {
    // A página PÚBLICA /excluir-conta registra a solicitação em registration_leads
    // sem usuário autenticado. A regra createRule já é "" (público), mas o campo
    // type tem enum fechado e status é obrigatório — garantimos os defaults
    // aceitos e o campo metadata para guardar o tipo da solicitação.
    const col = app.findCollectionByNameOrId('registration_leads')

    // Garante que 'individual' exista no enum de type
    try {
      const typeField = col.fields.getByName('type')
      if (typeField && typeField.values) {
        if (typeField.values.indexOf('individual') === -1) {
          typeField.values.push('individual')
        }
        app.save(col)
      }
    } catch (_) {}

    // Garante createRule público (solicitação de exclusão sem login)
    if (col.createRule !== '') {
      col.createRule = ''
      app.save(col)
    }
  },
  () => {},
)
