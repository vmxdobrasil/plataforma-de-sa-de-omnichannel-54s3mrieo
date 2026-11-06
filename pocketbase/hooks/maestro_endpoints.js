// ============================================================
// INTEGRAÇÃO MAESTRO (ADAPTA) — V MED BRASIL
// Endpoints de leitura e webhook de leads protegidos por token.
// O token mora em integration_secrets (coleção fechada).
//
// NOTA: o JSVM do PocketBase executa cada callback em um pool separado,
// então toda a lógica fica INLINE dentro do handler (nada no topo).
// ============================================================

// ------------------------------------------------------------
// POST /backend/v1/n8n-webhook — recebe leads do Maestro/n8n
// ------------------------------------------------------------
routerAdd('POST', '/backend/v1/n8n-webhook', (e) => {
  // --- credenciais (inline) ---
  var queryToken = (e.request.url.query().get('token') || '').trim()
  var headerAuth = (e.request.header.get('Authorization') || '').trim()
  var headerCustom = (e.request.header.get('x-maestro-token') || '').trim()
  var providedToken = queryToken || headerCustom
  if (!providedToken && headerAuth.indexOf('Bearer ') === 0) {
    providedToken = headerAuth.substring(7).trim()
  } else if (!providedToken && headerAuth) {
    providedToken = headerAuth
  }

  var configuredToken = ''
  try {
    var tokenRec = $app.findFirstRecordByData(
      'integration_secrets',
      'key',
      'maestro_integration_token',
    )
    configuredToken = (tokenRec.getString('value_text') || '').trim()
  } catch (_) {}

  var tokenStatus = ''
  try {
    var statusRec = $app.findFirstRecordByData('integration_secrets', 'key', 'maestro_token_status')
    tokenStatus = (statusRec.getString('value_text') || '').trim()
  } catch (_) {}

  var body = e.requestInfo().body || {}
  var leadsArr = Array.isArray(body.leads) ? body.leads : null

  var looksMaestro = false
  if (providedToken) looksMaestro = true
  if (!looksMaestro && leadsArr) {
    for (var i = 0; i < leadsArr.length; i++) {
      var s = String((leadsArr[i] && leadsArr[i].source) || '')
        .toLowerCase()
        .trim()
      if (s.indexOf('maestro') === 0) looksMaestro = true
    }
  }
  if (
    !looksMaestro &&
    String(body.source || '')
      .toLowerCase()
      .trim()
      .indexOf('maestro') === 0
  ) {
    looksMaestro = true
  }

  if (looksMaestro) {
    if (!providedToken) {
      return e.json(401, {
        success: false,
        error: 'Token não fornecido. Envie Authorization: Bearer <token>',
      })
    }
    if (tokenStatus === 'revoked') {
      return e.json(401, {
        success: false,
        error: 'Token do Maestro revogado. Gere uma nova credencial no painel admin.',
      })
    }
    if (!configuredToken || providedToken !== configuredToken) {
      return e.json(401, { success: false, error: 'Token inválido ou expirado.' })
    }
  }

  var validSources = [
    'maestro',
    'site',
    'whatsapp',
    'instagram',
    'facebook',
    'indicacao',
    'organico',
    'google',
  ]

  function normalizePhone(raw) {
    var digits = String(raw === undefined || raw === null ? '' : raw).replace(/\D/g, '')
    if (digits.length < 8) return ''
    if (digits.length === 10 || digits.length === 11) digits = '55' + digits
    if (digits.indexOf('55') === 0 && digits.length === 12) {
      digits = '55' + digits.substring(2, 4) + '9' + digits.substring(4)
    }
    return digits
  }

  function processLead(item) {
    var rawPhone = item.phone !== undefined && item.phone !== null ? item.phone : item.telefone
    var rawName = item.nome !== undefined ? item.nome : item.name
    var email = String(item.email || '').trim()
    var messageText = item.mensagem !== undefined ? item.mensagem : item.message || ''
    var rawDate = item.data !== undefined ? item.data : item.date || ''
    var rawType = item.type || 'individual'

    var source = String(item.source || '')
      .toLowerCase()
      .trim()
    if (!source || validSources.indexOf(source) === -1) source = 'maestro'

    var phone = normalizePhone(rawPhone)
    var name = String(rawName === undefined || rawName === null ? '' : rawName).trim()

    if (!name) return { success: false, error: "O campo 'nome' é obrigatório." }
    if (!phone && !email) {
      return { success: false, error: "Informe 'phone' ou 'email' para contato." }
    }

    var existing = null
    if (phone) {
      try {
        var byPhone = $app.findRecordsByFilter(
          'registration_leads',
          "phone = '" + phone + "'",
          '',
          1,
          0,
        )
        if (byPhone.length > 0) existing = byPhone[0]
      } catch (_) {}
    }
    if (!existing && email) {
      try {
        var safeEmail = email.replace(/'/g, '')
        var byEmail = $app.findRecordsByFilter(
          'registration_leads',
          "email = '" + safeEmail + "'",
          '',
          1,
          0,
        )
        if (byEmail.length > 0) existing = byEmail[0]
      } catch (_) {}
    }

    try {
      if (existing) {
        if (name && existing.getString('name') !== name) existing.set('name', name)
        if (phone && !existing.getString('phone')) existing.set('phone', phone)
        if (email && !existing.getString('email')) existing.set('email', email)
        if (messageText || rawDate) {
          // metadata pode vir como mapa Go (não aceita set de propriedade direto
          // quando vazio vem como slice). Reconstruímos um objeto plano.
          var metaIn = existing.get('metadata')
          var metaOut = {}
          if (metaIn && typeof metaIn === 'object' && !Array.isArray(metaIn)) {
            for (var mk in metaIn) {
              if (Object.prototype.hasOwnProperty.call(metaIn, mk)) metaOut[mk] = metaIn[mk]
            }
          }
          if (messageText) metaOut.maestro_message = messageText
          if (rawDate) metaOut.maestro_date = rawDate
          existing.set('metadata', metaOut)
        }
        $app.save(existing)
        return {
          success: true,
          action: 'updated',
          id: existing.id,
          name: existing.getString('name'),
          phone: phone || existing.getString('phone'),
        }
      }

      var col = $app.findCollectionByNameOrId('registration_leads')
      var rec = new Record(col)
      rec.set('name', name)
      rec.set('email', email || phone + '@sem-email.local')
      rec.set('phone', phone)
      rec.set('type', rawType)
      rec.set('status', 'pending')
      try {
        rec.set('source', source)
      } catch (_) {}

      if (messageText || rawDate) {
        rec.set('metadata', {
          maestro_message: messageText,
          maestro_date: rawDate,
          origem: source,
        })
      }

      $app.save(rec)
      return {
        success: true,
        action: 'created',
        id: rec.id,
        name: rec.getString('name'),
        phone: phone,
      }
    } catch (err) {
      return {
        success: false,
        error: String(err && err.message ? err.message : err),
      }
    }
  }

  if (leadsArr) {
    var created = 0
    var updated = 0
    var skipped = 0
    var failed = 0
    var results = []

    for (var j = 0; j < leadsArr.length; j++) {
      var res = processLead(leadsArr[j] || {})
      if (res.success) {
        if (res.action === 'created') created++
        else if (res.action === 'updated') updated++
        else skipped++
      } else {
        failed++
      }
      results.push(res)
    }

    return e.json(200, {
      success: true,
      mode: 'batch',
      total: leadsArr.length,
      created: created,
      updated: updated,
      skipped: skipped,
      failed: failed,
      results: results.slice(0, 10),
    })
  }

  var single = processLead(body)
  if (!single.success) return e.json(400, { success: false, error: single.error })
  return e.json(200, { success: true, mode: 'single', action: single.action, lead: single })
})

// ------------------------------------------------------------
// GET /backend/v1/leads — últimos leads (?source=, ?limit=)
// ------------------------------------------------------------
routerAdd('GET', '/backend/v1/leads', (e) => {
  var queryToken = (e.request.url.query().get('token') || '').trim()
  var headerAuth = (e.request.header.get('Authorization') || '').trim()
  var headerCustom = (e.request.header.get('x-maestro-token') || '').trim()
  var providedToken = queryToken || headerCustom
  if (!providedToken && headerAuth.indexOf('Bearer ') === 0) {
    providedToken = headerAuth.substring(7).trim()
  } else if (!providedToken && headerAuth) {
    providedToken = headerAuth
  }

  if (!providedToken) {
    return e.json(401, {
      success: false,
      error: 'Token não fornecido. Envie Authorization: Bearer <token>',
    })
  }

  var configuredToken = ''
  try {
    var tokenRec = $app.findFirstRecordByData(
      'integration_secrets',
      'key',
      'maestro_integration_token',
    )
    configuredToken = (tokenRec.getString('value_text') || '').trim()
  } catch (_) {}

  var tokenStatus = ''
  try {
    var statusRec = $app.findFirstRecordByData('integration_secrets', 'key', 'maestro_token_status')
    tokenStatus = (statusRec.getString('value_text') || '').trim()
  } catch (_) {}

  if (tokenStatus === 'revoked') {
    return e.json(401, {
      success: false,
      error: 'Token do Maestro revogado. Gere uma nova credencial no painel admin.',
    })
  }
  if (!configuredToken || providedToken !== configuredToken) {
    return e.json(401, { success: false, error: 'Token inválido ou expirado.' })
  }

  var query = e.request.url.query()
  var source = (query.get('source') || '').trim()
  var limitParam = parseInt(query.get('limit') || '50', 10)
  var limit = Math.max(1, Math.min(200, isNaN(limitParam) ? 50 : limitParam))

  var filter = "id != ''"
  if (source) filter = "source = '" + source.replace(/'/g, '') + "'"

  try {
    var records = $app.findRecordsByFilter('registration_leads', filter, '-created', limit, 0)
    var leads = []
    for (var i = 0; i < records.length; i++) {
      var r = records[i]
      leads.push({
        id: r.id,
        nome: r.getString('name'),
        name: r.getString('name'),
        email: r.getString('email'),
        phone: r.getString('phone'),
        type: r.getString('type'),
        status: r.getString('status'),
        source: r.getString('source'),
        created: r.getString('created'),
        updated: r.getString('updated'),
      })
    }
    return e.json(200, { success: true, total: leads.length, limit: limit, leads: leads })
  } catch (err) {
    return e.json(500, {
      success: false,
      error: 'Erro ao consultar leads: ' + String(err && err.message ? err.message : err),
    })
  }
})

// ------------------------------------------------------------
// GET /backend/v1/leads/count — contagem (?periodo=hoje|7d|30d)
// ------------------------------------------------------------
routerAdd('GET', '/backend/v1/leads/count', (e) => {
  var queryToken = (e.request.url.query().get('token') || '').trim()
  var headerAuth = (e.request.header.get('Authorization') || '').trim()
  var headerCustom = (e.request.header.get('x-maestro-token') || '').trim()
  var providedToken = queryToken || headerCustom
  if (!providedToken && headerAuth.indexOf('Bearer ') === 0) {
    providedToken = headerAuth.substring(7).trim()
  } else if (!providedToken && headerAuth) {
    providedToken = headerAuth
  }

  if (!providedToken) {
    return e.json(401, {
      success: false,
      error: 'Token não fornecido. Envie Authorization: Bearer <token>',
    })
  }

  var configuredToken = ''
  try {
    var tokenRec = $app.findFirstRecordByData(
      'integration_secrets',
      'key',
      'maestro_integration_token',
    )
    configuredToken = (tokenRec.getString('value_text') || '').trim()
  } catch (_) {}

  var tokenStatus = ''
  try {
    var statusRec = $app.findFirstRecordByData('integration_secrets', 'key', 'maestro_token_status')
    tokenStatus = (statusRec.getString('value_text') || '').trim()
  } catch (_) {}

  if (tokenStatus === 'revoked') {
    return e.json(401, {
      success: false,
      error: 'Token do Maestro revogado. Gere uma nova credencial no painel admin.',
    })
  }
  if (!configuredToken || providedToken !== configuredToken) {
    return e.json(401, { success: false, error: 'Token inválido ou expirado.' })
  }

  var periodo = (e.request.url.query().get('periodo') || '').toLowerCase().trim()

  try {
    var totalAll = $app.countRecords('registration_leads')

    var now = new Date()
    var startDate = null
    if (periodo === 'hoje' || periodo === 'today') {
      startDate = new Date(now.getFullYear(), now.getMonth(), now.getDate())
        .toISOString()
        .replace('T', ' ')
        .substring(0, 19)
    } else if (periodo === '7d') {
      startDate = new Date(now.getTime() - 7 * 86400000)
        .toISOString()
        .replace('T', ' ')
        .substring(0, 19)
    } else if (periodo === '30d') {
      startDate = new Date(now.getTime() - 30 * 86400000)
        .toISOString()
        .replace('T', ' ')
        .substring(0, 19)
    }

    var countPeriodo = totalAll
    if (startDate) {
      try {
        countPeriodo = $app.countRecords('registration_leads', "created >= '" + startDate + "'")
      } catch (_) {
        countPeriodo = 0
      }
    }

    var byStatus = []
    try {
      var rows = arrayOf(new DynamicModel({ status: '', count: 0 }))
      $app
        .db()
        .newQuery(
          'SELECT status, COUNT(*) as count FROM registration_leads GROUP BY status ORDER BY count DESC',
        )
        .all(rows)
      for (var i = 0; i < rows.length; i++) {
        byStatus.push({ status: rows[i].status, count: rows[i].count })
      }
    } catch (_) {}

    var bySource = []
    try {
      var srows = arrayOf(new DynamicModel({ source: '', count: 0 }))
      $app
        .db()
        .newQuery(
          'SELECT source, COUNT(*) as count FROM registration_leads GROUP BY source ORDER BY count DESC',
        )
        .all(srows)
      for (var k = 0; k < srows.length; k++) {
        bySource.push({ source: srows[k].source, count: srows[k].count })
      }
    } catch (_) {}

    var byType = []
    try {
      var trows = arrayOf(new DynamicModel({ type: '', count: 0 }))
      $app
        .db()
        .newQuery(
          'SELECT type, COUNT(*) as count FROM registration_leads GROUP BY type ORDER BY count DESC',
        )
        .all(trows)
      for (var m = 0; m < trows.length; m++) {
        byType.push({ type: trows[m].type, count: trows[m].count })
      }
    } catch (_) {}

    return e.json(200, {
      success: true,
      periodo_solicitado: periodo || 'total',
      count: countPeriodo,
      total_geral: totalAll,
      by_status: byStatus,
      by_source: bySource,
      by_type: byType,
    })
  } catch (err) {
    return e.json(500, {
      success: false,
      error: 'Erro ao calcular contagem: ' + String(err && err.message ? err.message : err),
    })
  }
})

// ------------------------------------------------------------
// GET /backend/v1/groups — agrupamentos por especialidade/categoria
// ------------------------------------------------------------
routerAdd('GET', '/backend/v1/groups', (e) => {
  var queryToken = (e.request.url.query().get('token') || '').trim()
  var headerAuth = (e.request.header.get('Authorization') || '').trim()
  var headerCustom = (e.request.header.get('x-maestro-token') || '').trim()
  var providedToken = queryToken || headerCustom
  if (!providedToken && headerAuth.indexOf('Bearer ') === 0) {
    providedToken = headerAuth.substring(7).trim()
  } else if (!providedToken && headerAuth) {
    providedToken = headerAuth
  }

  if (!providedToken) {
    return e.json(401, {
      success: false,
      error: 'Token não fornecido. Envie Authorization: Bearer <token>',
    })
  }

  var configuredToken = ''
  try {
    var tokenRec = $app.findFirstRecordByData(
      'integration_secrets',
      'key',
      'maestro_integration_token',
    )
    configuredToken = (tokenRec.getString('value_text') || '').trim()
  } catch (_) {}

  var tokenStatus = ''
  try {
    var statusRec = $app.findFirstRecordByData('integration_secrets', 'key', 'maestro_token_status')
    tokenStatus = (statusRec.getString('value_text') || '').trim()
  } catch (_) {}

  if (tokenStatus === 'revoked') {
    return e.json(401, {
      success: false,
      error: 'Token do Maestro revogado. Gere uma nova credencial no painel admin.',
    })
  }
  if (!configuredToken || providedToken !== configuredToken) {
    return e.json(401, { success: false, error: 'Token inválido ou expirado.' })
  }

  try {
    var records = $app.findRecordsByFilter('registration_leads', "id != ''", '-created', 2000, 0)
    var map = {}
    for (var i = 0; i < records.length; i++) {
      var r = records[i]
      var meta = r.get('metadata') || {}
      var key = meta.specialty || meta.category || r.getString('type') || 'sem_categoria'
      if (!map[key]) map[key] = { name: key, group_name: key, leads_count: 0, last_lead_at: '' }
      map[key].leads_count++
      var created = r.getString('created')
      if (created > map[key].last_lead_at) map[key].last_lead_at = created
    }

    var groups = []
    for (var k in map) {
      if (map.hasOwnProperty(k)) groups.push(map[k])
    }
    groups.sort(function (a, b) {
      return b.leads_count - a.leads_count
    })

    return e.json(200, { success: true, total_groups: groups.length, groups: groups })
  } catch (err) {
    return e.json(500, {
      success: false,
      error: 'Erro ao listar grupos: ' + String(err && err.message ? err.message : err),
    })
  }
})

// ------------------------------------------------------------
// GET /backend/v1/maestro-token/status — máscara/status (admin)
// ------------------------------------------------------------
routerAdd(
  'GET',
  '/backend/v1/maestro-token/status',
  (e) => {
    var authRecord = e.auth
    if (!authRecord) return e.unauthorizedError('Autenticação necessária.')

    var role = authRecord.getString ? authRecord.getString('role') : authRecord.get('role')
    var isSuperuser = authRecord.collectionName === '_superusers'
    if (!isSuperuser && role !== 'admin') {
      return e.forbiddenError('Apenas administradores.')
    }

    var raw = ''
    try {
      var rec = $app.findFirstRecordByData(
        'integration_secrets',
        'key',
        'maestro_integration_token',
      )
      raw = (rec.getString('value_text') || '').trim()
    } catch (_) {}

    var status = 'active'
    try {
      var srec = $app.findFirstRecordByData('integration_secrets', 'key', 'maestro_token_status')
      status = (srec.getString('value_text') || 'active').trim()
    } catch (_) {}

    return e.json(200, {
      success: true,
      status: status,
      token: status === 'revoked' ? '' : raw,
      masked_token: raw ? 'sk-mst-••••••••' + raw.slice(-4) : '',
      configured: !!raw,
    })
  },
  $apis.requireAuth(),
)

// ------------------------------------------------------------
// POST /backend/v1/maestro-token — regenerate | revoke (admin)
// ------------------------------------------------------------
routerAdd(
  'POST',
  '/backend/v1/maestro-token',
  (e) => {
    var authRecord = e.auth
    if (!authRecord) return e.unauthorizedError('Autenticação necessária.')

    var role = authRecord.getString ? authRecord.getString('role') : authRecord.get('role')
    var isSuperuser = authRecord.collectionName === '_superusers'
    if (!isSuperuser && role !== 'admin') {
      return e.forbiddenError('Apenas administradores.')
    }

    function writeSecret(key, value) {
      var rec = null
      try {
        rec = $app.findFirstRecordByData('integration_secrets', 'key', key)
      } catch (_) {}
      if (!rec) {
        var col = $app.findCollectionByNameOrId('integration_secrets')
        rec = new Record(col)
        rec.set('key', key)
      }
      rec.set('value_text', value)
      $app.save(rec)
    }

    var body = e.requestInfo().body || {}
    var action = String(body.action || '')
      .toLowerCase()
      .trim()

    if (action === 'revoke') {
      writeSecret('maestro_token_status', 'revoked')
      return e.json(200, {
        success: true,
        action: 'revoke',
        status: 'revoked',
        message: 'Token revogado. Requisições futuras retornarão 401.',
      })
    }

    if (action === 'regenerate') {
      var raw = 'mst_live_' + $security.randomString(32)
      writeSecret('maestro_integration_token', raw)
      writeSecret('maestro_token_status', 'active')
      return e.json(200, {
        success: true,
        action: 'regenerate',
        token: raw,
        masked_token: 'sk-mst-••••••••' + raw.slice(-4),
        status: 'active',
        message: 'Novo token gerado. Copie agora: ele não será exibido novamente.',
      })
    }

    return e.json(400, {
      success: false,
      error: 'Ação inválida. Use "regenerate" ou "revoke".',
    })
  },
  $apis.requireAuth(),
)

// ------------------------------------------------------------
// GET /backend/v1/maestro/summary — resumo do CRM para o Maestro
// ------------------------------------------------------------
routerAdd('GET', '/backend/v1/maestro/summary', (e) => {
  var queryToken = (e.request.url.query().get('token') || '').trim()
  var headerAuth = (e.request.header.get('Authorization') || '').trim()
  var headerCustom = (e.request.header.get('x-maestro-token') || '').trim()
  var providedToken = queryToken || headerCustom
  if (!providedToken && headerAuth.indexOf('Bearer ') === 0) {
    providedToken = headerAuth.substring(7).trim()
  } else if (!providedToken && headerAuth) {
    providedToken = headerAuth
  }

  if (!providedToken) {
    return e.json(401, {
      success: false,
      error: 'Token não fornecido. Envie Authorization: Bearer <token>',
    })
  }

  var configuredToken = ''
  try {
    var tokenRec = $app.findFirstRecordByData(
      'integration_secrets',
      'key',
      'maestro_integration_token',
    )
    configuredToken = (tokenRec.getString('value_text') || '').trim()
  } catch (_) {}

  if (!configuredToken || providedToken !== configuredToken) {
    return e.json(401, { success: false, error: 'Token inválido ou expirado.' })
  }

  try {
    var total = $app.countRecords('registration_leads')
    var byStatus = []
    try {
      var rows = arrayOf(new DynamicModel({ status: '', count: 0 }))
      $app
        .db()
        .newQuery(
          'SELECT status, COUNT(*) as count FROM registration_leads GROUP BY status ORDER BY count DESC',
        )
        .all(rows)
      for (var i = 0; i < rows.length; i++) {
        byStatus.push({ status: rows[i].status, count: rows[i].count })
      }
    } catch (_) {}

    return e.json(200, {
      success: true,
      project: 'V MED BRASIL',
      timestamp: new Date().toISOString(),
      summary: {
        crm: { total_leads: total, by_status: byStatus },
      },
      endpoints: {
        webhook: '/backend/v1/n8n-webhook',
        leads: '/backend/v1/leads',
        count: '/backend/v1/leads/count',
        groups: '/backend/v1/groups',
      },
    })
  } catch (err) {
    return e.json(500, {
      success: false,
      error: 'Erro ao montar resumo: ' + String(err && err.message ? err.message : err),
    })
  }
})
