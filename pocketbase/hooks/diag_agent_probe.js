// ENDPOINT TEMPORÁRIO DE DIAGNÓSTICO — remover após o teste.
// Executa uma pergunta real contra um agente da equipe bônus para validar
// prompt, ferramentas e memória. Protegido por segredo (404 se não bater).
//
// O runtime de agentes exige um user_id que exista de fato, então o handler
// resolve o primeiro usuário da coleção users (contexto de superuser) em vez
// de inventar um id.
routerAdd('POST', '/backend/v1/diag/agent-probe', (e) => {
  const expected = $secrets.get('WALT_DIAG_TOKEN') || ''
  const query = e.requestInfo().query || {}
  const provided = String(query.token || '')

  if (!expected || provided !== expected) {
    return e.json(404, { error: 'not found' })
  }

  try {
    var body = e.requestInfo().body || {}
    var slug = String(body.agent_slug || '').trim()
    var message = String(body.message || '').trim()
    if (!slug || !message) {
      return e.json(400, { error: 'agent_slug and message are required' })
    }

    // Resolve um usuário real — o runtime recusa user_id inexistente.
    var userId = ''
    try {
      var users = $app.findRecordsByFilter('users', "id != ''", 'created', 1, 0)
      if (users.length > 0) userId = users[0].id
    } catch (_) {}

    if (!userId) {
      return e.json(409, { error: 'no user exists in this project; cannot probe agent' })
    }

    var conv = $ai.agent(slug).getOrCreateConversation({
      user_id: userId,
      id: null,
      title: 'Diagnóstico Walt',
    })

    var res = $ai.agent(slug).chat({
      user_id: userId,
      conversation_id: conv.id,
      message: message,
    })

    return e.json(200, {
      agent: slug,
      probe_user_id: userId,
      conversation_id: conv.id,
      content: res.content,
      iterations: res.iterations,
      citations: res.citations || [],
      tool_calls: res.tool_calls || [],
    })
  } catch (err) {
    return e.json(500, {
      error: String(err),
      name: err && err.name ? err.name : '',
    })
  }
})
