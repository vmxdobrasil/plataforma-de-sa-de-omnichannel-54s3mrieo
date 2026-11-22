migrate(
  (app) => {
    // Destrava as fontes de memória presas em `processing`.
    //
    // Histórico das tentativas:
    // 0125 regravou o payload mantendo o status — não reindexou.
    // 0126 (primeira versão) tentou criar fonte nova — falhou no índice único
    //   de `agent_id`: um agente tem UMA fonte por payload.
    //
    // Nada de duplicar: a fonte é a mesma, o que muda é o status. Devolver para
    // `pending` faz o indexador pegar o conteúdo de novo, do zero.
    const fontes = app.findCollectionByNameOrId('_agent_memory_sources')

    let travadas = []
    try {
      travadas = app.findRecordsByFilter(fontes.id, 'status = {:s}', 'created', 200, 0, {
        s: 'processing',
      })
    } catch (_) {
      return
    }

    for (let i = 0; i < travadas.length; i++) {
      const r = travadas[i]
      r.set('status', 'pending')
      r.set('error', '')
      app.save(r)
    }
  },
  () => {
    // down: reindexar é idempotente e não altera conteúdo.
  },
)
