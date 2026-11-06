migrate(
  (app) => {
    const secretsCol = app.findCollectionByNameOrId('integration_secrets')

    const upsert = (key, value) => {
      let rec = null
      try {
        rec = app.findFirstRecordByData('integration_secrets', 'key', key)
      } catch (_) {}
      if (!rec) {
        rec = new Record(secretsCol)
        rec.set('key', key)
      }
      rec.set('value_text', value)
      app.save(rec)
    }

    // Token inicial (será regenerado pelo painel)
    let hasToken = true
    try {
      app.findFirstRecordByData('integration_secrets', 'key', 'maestro_integration_token')
    } catch (_) {
      hasToken = false
    }
    if (!hasToken) upsert('maestro_integration_token', 'mst_live_' + $security.randomString(32))
    upsert('maestro_token_status', 'active')

    // Coleção de estado do checklist (passos concluídos)
    let stateExists = true
    try {
      app.findCollectionByNameOrId('integration_state')
    } catch (_) {
      stateExists = false
    }

    if (!stateExists) {
      const stateCol = new Collection({
        name: 'integration_state',
        type: 'base',
        listRule: "@request.auth.id != ''",
        viewRule: "@request.auth.id != ''",
        createRule: "@request.auth.id != ''",
        updateRule: "@request.auth.id != ''",
        deleteRule: "@request.auth.id != ''",
        fields: [
          { name: 'step', type: 'text', required: true },
          { name: 'done_at', type: 'date', required: false },
          { name: 'integration', type: 'text', required: false },
          { name: 'created', type: 'autodate', onCreate: true, onUpdate: false },
          { name: 'updated', type: 'autodate', onCreate: true, onUpdate: true },
        ],
        indexes: [
          'CREATE UNIQUE INDEX idx_integration_state_step ON integration_state (integration, step)',
        ],
      })
      app.save(stateCol)
    }

    // Campos de origem/Maestro em registration_leads (para rastrear de onde veio)
    try {
      const leadsCol = app.findCollectionByNameOrId('registration_leads')
      let hasSource = false
      try {
        hasSource = !!leadsCol.fields.getByName('source')
      } catch (_) {
        hasSource = false
      }
      if (!hasSource) {
        leadsCol.fields.add(
          new SelectField({
            name: 'source',
            required: false,
            maxSelect: 1,
            values: [
              'maestro',
              'site',
              'whatsapp',
              'instagram',
              'facebook',
              'indicacao',
              'organico',
              'google',
            ],
          }),
        )
        app.save(leadsCol)
      }
    } catch (_) {}
  },
  (app) => {
    try {
      const leadsCol = app.findCollectionByNameOrId('registration_leads')
      try {
        const f = leadsCol.fields.getByName('source')
        if (f) {
          leadsCol.fields.removeById(f.id)
          app.save(leadsCol)
        }
      } catch (_) {}
    } catch (_) {}
  },
)
