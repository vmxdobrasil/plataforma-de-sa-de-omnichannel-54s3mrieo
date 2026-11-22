migrate(
  (app) => {
    // Substitui as fontes de memória TRAVADAS em `processing`.
    //
    // A tentativa anterior (0125) regravava o payload da fonte existente. Não
    // funcionou: o registro continua em `processing` desde 10/11. O índice não é
    // reconstruído ao salvar o mesmo registro — precisa de uma fonte NOVA, para
    // que a indexação comece do zero.
    //
    // Aqui: para cada fonte presa em `processing`, cria uma fonte nova com o
    // mesmo texto e apaga a antiga. O conteúdo é preservado; só o índice muda.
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
      const velha = travadas[i]
      const payload = velha.get('payload')
      if (!payload) continue

      const nova = new Record(fontes)
      nova.set('agent_id', velha.get('agent_id'))
      nova.set('type', velha.get('type') || 'text')
      nova.set('status', 'pending')
      nova.set('payload', payload)
      app.save(nova)

      app.delete(velha)
    }
  },
  () => {
    // down: as fontes novas são equivalentes às antigas em conteúdo.
  },
)
