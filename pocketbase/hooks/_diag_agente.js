// Diagnóstico: o agente health-bi responde usando a memória que está em
// `processing`? Um hook temporário com segredo executa o agente sem sessão.
//
// Responde em GET /backend/v1/_diag/agente — protegido por SELFTEST_KEY.
// Este arquivo deve ser APAGADO depois do teste.
routerAdd(
  'GET',
  '/backend/v1/_diag/agente',
  (e) => {
    const chave = $secrets.get('SELFTEST_KEY')
    if (!chave || e.request.header.get('X-Selftest') !== chave) {
      return e.json(404, { error: 'not found' })
    }

    const slug = String(e.request.queryParam('slug') || 'health-bi')
    const pergunta = String(
      e.request.queryParam('q') || 'Qual o status da agenda hoje? Responda em uma frase.',
    )

    // Precisa de um user_id existente para o agente.
    let userId = ''
    try {
      const lista = $app.findRecordsByFilter('users', "id != ''", 'created', 1, 0)
      if (lista.length > 0) userId = lista[0].id
    } catch (_) {
      userId = ''
    }

    let resultado = {}
    try {
      const agente = $ai.agent(slug)
      const conversa = agente.getOrCreateConversation({ user_id: userId })
      const resposta = agente.chat({
        user_id: userId,
        conversation_id: conversa.id,
        message: pergunta,
        stream: false,
      })
      resultado = {
        ok: true,
        slug: slug,
        conversa: conversa.id,
        resposta:
          typeof resposta === 'string' ? resposta.slice(0, 900) : String(resposta).slice(0, 900),
      }
    } catch (err) {
      resultado = { ok: false, slug: slug, erro: String(err && err.message ? err.message : err) }
    }

    return e.json(200, resultado)
  },
  $apis.requireAuth(),
)
