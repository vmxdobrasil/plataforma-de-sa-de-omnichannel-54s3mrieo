// EQUIPE BÔNUS — endpoints de chat para os 7 agentes do V MED BRASIL.
//
// ATENÇÃO: o PocketBase executa cada callback num VM separado. Nada declarado
// no topo do arquivo é visível dentro do routerAdd — a lista de slugs é
// repetida em cada handler de propósito (extrair para o topo quebra em runtime).

routerAdd(
  'POST',
  '/backend/v1/equipe-bonus/chat',
  (e) => {
    try {
      var slugs = [
        'revenue-director',
        'credentialing-manager',
        'schedule-curator',
        'corporate-benefits-sales',
        'compliance-lgpd',
        'health-bi',
        'patient-journey',
      ]

      var body = e.requestInfo().body || {}
      var userId = e.auth && e.auth.id
      if (!userId) return e.unauthorizedError('auth required')

      var slug = String(body.agent_slug || '').trim()
      if (!slug) return e.badRequestError('agent_slug is required')
      if (slugs.indexOf(slug) === -1) {
        return e.badRequestError('agent_slug inválido: ' + slug)
      }

      if (!body.message || !String(body.message).trim()) {
        return e.badRequestError('message is required')
      }

      var conv = $ai.agent(slug).getOrCreateConversation({
        user_id: userId,
        id: body.conversation_id || null,
      })

      var iter = $ai.agent(slug).chat({
        user_id: userId,
        conversation_id: conv.id,
        message: String(body.message),
        stream: true,
      })

      e.response.header().set('Content-Type', 'text/event-stream')
      e.response.header().set('Cache-Control', 'no-cache')
      e.response.header().set('X-Conversation-Id', conv.id)
      $response.stream(e, iter)
    } catch (err) {
      if (err instanceof SkipAiConfigError)
        return e.json(503, { error: 'AI temporarily unavailable' })
      if (err instanceof SkipAiAgentsError) {
        var status = err.status || 500
        return e.json(status, {
          error: status >= 500 ? 'agent request failed' : err.message,
        })
      }
      if (err instanceof SkipAiError) {
        var s2 = err.status || 502
        return e.json(s2, {
          error: s2 >= 500 ? 'AI temporarily unavailable' : err.message,
        })
      }
      throw err
    }
  },
  $apis.requireAuth(),
)

// Lista os agentes da equipe bônus com tier e quantidade de coleções expostas.
routerAdd(
  'GET',
  '/backend/v1/equipe-bonus/agentes',
  (e) => {
    try {
      var slugs = [
        'revenue-director',
        'credentialing-manager',
        'schedule-curator',
        'corporate-benefits-sales',
        'compliance-lgpd',
        'health-bi',
        'patient-journey',
      ]

      var userId = e.auth && e.auth.id
      if (!userId) return e.unauthorizedError('auth required')

      var agentsCol = $app.findCollectionByNameOrId('_agents')
      var out = []

      for (var i = 0; i < slugs.length; i++) {
        var slug = slugs[i]
        var rec = null
        try {
          rec = $app.findFirstRecordByData(agentsCol.id, 'slug', slug)
        } catch (_) {
          continue
        }

        var toolsCount = 0
        try {
          var tools = $app.findRecordsByFilter(
            '_agent_tools',
            "agent_id = '" + rec.id + "'",
            '',
            100,
            0,
          )
          toolsCount = tools.length
        } catch (_) {}

        out.push({
          slug: slug,
          name: rec.getString('name'),
          description: rec.getString('description'),
          tier: rec.getString('tier'),
          tools_count: toolsCount,
        })
      }

      return e.json(200, { data: out })
    } catch (err) {
      return e.json(500, { error: 'failed to list bonus agents: ' + String(err) })
    }
  },
  $apis.requireAuth(),
)
