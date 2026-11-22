migrate(
  (app) => {
    // Governança dos agentes — V MED BRASIL
    //
    // DEFEITO CORRIGIDO: as fontes de memória dos agentes da equipe Bônus
    // ficaram presas em `processing` desde 10/11. O conteúdo existe no campo
    // `payload`, mas nunca foi indexado — então o agente responde sem o
    // conhecimento operacional que define o papel dele.
    //
    // Caso concreto: `health-bi` sem as definições de métrica não distingue
    // ocupação de lotação, nem sabe que ocupação alta com recorrência baixa não
    // é sucesso. `schedule-curator` sem as definições não separa no-show de
    // cancelamento.
    //
    // Ação: regrava o payload de cada fonte travada. Regravar dispara nova
    // indexação; o status deve voltar a `ready`.
    const fontes = app.findCollectionByNameOrId('_agent_memory_sources')

    let registros = []
    try {
      registros = app.findRecordsByFilter(fontes.id, 'status = {:s}', 'created', 200, 0, {
        s: 'processing',
      })
    } catch (_) {
      return
    }

    for (let i = 0; i < registros.length; i++) {
      const r = registros[i]
      const payload = r.get('payload')
      if (!payload) continue

      // Regrava o mesmo conteúdo: o índice é reconstruído a partir dele.
      r.set('payload', payload)
      r.set('error', '')
      app.save(r)
    }
  },
  () => {
    // down: nada a desfazer. Reindexar é idempotente e não destrói conteúdo.
  },
)
