migrate(
  (app) => {
    // Coleção FECHADA (só superusuário) para segredos de integração.
    // Nunca usar system_settings/brand_settings para tokens: essas coleções
    // são legíveis por usuários do app.
    let exists = true
    try {
      app.findCollectionByNameOrId('integration_secrets')
    } catch (_) {
      exists = false
    }
    if (exists) return

    const col = new Collection({
      name: 'integration_secrets',
      type: 'base',
      listRule: null,
      viewRule: null,
      createRule: null,
      updateRule: null,
      deleteRule: null,
      fields: [
        { name: 'key', type: 'text', required: true },
        { name: 'value_text', type: 'text' },
        { name: 'created', type: 'autodate', onCreate: true, onUpdate: false },
        { name: 'updated', type: 'autodate', onCreate: true, onUpdate: true },
      ],
      indexes: ['CREATE UNIQUE INDEX idx_integration_secrets_key ON integration_secrets (key)'],
    })
    app.save(col)
  },
  (app) => {
    try {
      app.delete(app.findCollectionByNameOrId('integration_secrets'))
    } catch (_) {}
  },
)
