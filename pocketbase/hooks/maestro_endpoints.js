// ============================================================
// INTEGRAÇÃO MAESTRO (ADAPTA) — V MED BRASIL
// Endpoints de leitura e webhook de leads protegidos por token.
// O token mora em integration_secrets (coleção fechada).
// ============================================================

const SECRETS = 'integration_secrets'

function readSecret(key) {
  try {
    const rec = $app.findFirstRecordByData(SECRETS, 'key', key)
    return (rec.getString('value_text') || '').trim()
  } catch (_) {
    return ''
  }
}

function writeSecret(key, value) {
  let rec = null
  try {
    rec = $app.findFirstRecordByData(SECRETS, 'key', key)
  } catch (_) {}
  if (!rec) {
    const col = $app.findCollectionByNameOrId(SECRETS)
    rec = new Record(col)
    rec.set('key', key)
  }
  rec.set('value_text', value)
  $app.save(rec)
}

// Extrai o token do request (query, x-maestro-token ou Bearer)
function extractToken(e) {
  const queryToken = (e.request.url.query().get('token') || '').trim()
  const headerAuth = (e.request.header.get('Authorization') || '').trim()
  const headerCustom = (e.request.header.get('x-maestro-token') || '').trim()

  let provided = queryToken || headerCustom
  if (!provided && headerAuth.startsWith('Bearer ')) {
    provided = headerAuth.substring(7).trim()
  } else if (!provided && headerAuth) {
    provided = headerAuth
  }
  return provided
}

// Valida o token; devolve null quando OK ou a resposta de erro
function guard(e) {
  const provided = extractToken(e)
  if (!provided) {
    return e.json(401, {
      success: false,
      error: 'Token não fornecido. Envie Authorization: Bearer <token>',
    })
  }
  if (readSecret('maestro_token_status') === 'revoked') {
    return e.json(401, {
      success: false,
      error: 'Token do Maestro revogado. Gere uma nova credencial no painel admin.',
    })
  }
  const configured = readSecret('maestro_integration_token')
  if (!configured || provided !== configured) {
    return e.json(401, { success: false, error: 'Token inválido ou expirado.' })
  }
  return null
}

function isAdmin(record) {
  if (!record) return false
  if (record.collectionName === '_superusers') return true
  const role = record.getString ? record.getString('role') : record.get('role')
  return role === 'admin'
}

// ------------------------------------------------------------
// POST /backend/v1/n8n-webhook — recebe leads do Maestro/n8n
// ------------------------------------------------------------
routerAdd('POST', '/backend/v1/n8n-webhook', (e) => {
  const body = e.requestInfo().body || {}

  // Se o payload vem do Maestro, exige token válido
  const leadsArr = Array.isArray(body.leads) ? body.leads : null
  const looksMaestro =
    !!extractToken(e) ||
    (leadsArr &&
      leadsArr.some((l) =>
        String(l && l.source ? l.source : '')
          .toLowerCase()
          .trim()
          .startsWith('maestro'),
      )) ||
    String(body.source || '')
      .toLowerCase()
      .trim()
      .startsWith('maestro')

  if (looksMaestro) {
    const blocked = guard(e)
    if (blocked) return blocked
  }

  const validSources = [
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
    let digits = String(raw || '').replace(/\D/g, '')
    if (digits.length < 8) return ''
    if (digits.length === 10 || digits.length === 11) digits = '55' + digits
    if (digits.startsWith('55') && digits.length === 12) {
      digits = '55' + digits.substring(2, 4) + '9' + digits.substring(4)
    }
    return digits
  }

  function processLead(item) {
    const rawPhone = item.phone !== undefined && item.phone !== null ? item.phone : item.telefone
    const rawName = item.nome !== undefined ? item.nome : item.name
    const rawEmail = item.email || ''
    const messageText = item.mensagem !== undefined ? item.mensagem : item.message || ''
    const rawDate = item.data !== undefined ? item.data : item.date || ''
    const rawType = item.type || 'individual'

    let source = String(item.source || '')
      .toLowerCase()
      .trim()
    if (!source || validSources.indexOf(source) === -1) source = 'maestro'

    const phone = normalizePhone(rawPhone)
    const email = String(rawEmail || '').trim()
    const name = String(rawName || '').trim()

    if (!name) return { success: false, error: "O campo 'nome' é obrigatório." }
    if (!phone && !email) {
      return { success: false, error: "Informe 'phone' ou 'email' para contato." }
    }

    // Dedupe: por phone (se houver) ou por email
    let existing = null
    if (phone) {
      try {
        const recs = $app.findRecordsByFilter('registration_leads', `phone = '${phone}'`, '', 1, 0)
        if (recs.length > 0) existing = recs[0]
      } catch (_) {}
    }
    if (!existing && email) {
      try {
        const recs = $app.findRecordsByFilter(
          'registration_leads',
          `email = '${email.replace(/'/g, '')}'`,
          '',
          1,
          0,
        )
        if (recs.length > 0) existing = recs[0]
      } catch (_) {}
    }

    try {
      if (existing) {
        // Atualiza só o que veio e está vazio/diferente
        if (name && existing.getString('name') !== name) existing.set('name', name)
        if (phone && !existing.getString('phone')) existing.set('phone', phone)
        if (email && !existing.getString('email')) existing.set('email', email)
        if (messageText) {
          const meta = existing.get('metadata') || {}
          meta.maestro_message = messageText
          if (rawDate) meta.maestro_date = rawDate
          existing.set('metadata', meta)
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

      const col = $app.findCollectionByNameOrId('registration_leads')
      const rec = new Record(col)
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
      return { success: false, error: String(err && err.message ? err.message : err) }
    }
  }

  if (leadsArr) {
    let created = 0
    let updated = 0
    let skipped = 0
    let failed = 0
    const results = []

    for (let i = 0; i < leadsArr.length; i++) {
      const res = processLead(leadsArr[i] || {})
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

  const single = processLead(body)
  if (!single.success) return e.json(400, { success: false, error: single.error })
  return e.json(200, { success: true, mode: 'single', action: single.action, lead: single })
})

// ------------------------------------------------------------
// GET /backend/v1/leads — últimos leads (?source=, ?limit=)
// ------------------------------------------------------------
routerAdd('GET', '/backend/v1/leads', (e) => {
  const blocked = guard(e)
  if (blocked) return blocked

  const query = e.request.url.query()
  const source = (query.get('source') || '').trim()
  const limitParam = parseInt(query.get('limit') || '50', 10)
  const limit = Math.max(1, Math.min(200, isNaN(limitParam) ? 50 : limitParam))

  let filter = "id != ''"
  if (source) filter = `source = '${source.replace(/'/g, '')}'`

  try {
    const records = $app.findRecordsByFilter('registration_leads', filter, '-created', limit, 0)
    const leads = []
    for (let i = 0; i < records.length; i++) {
      const r = records[i]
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
  const blocked = guard(e)
  if (blocked) return blocked

  const periodo = (e.request.url.query().get('periodo') || '').toLowerCase().trim()

  try {
    const totalAll = $app.countRecords('registration_leads')

    const now = new Date()
    let startDate = null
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

    let countPeriodo = totalAll
    if (startDate) {
      try {
        countPeriodo = $app.countRecords('registration_leads', `created >= '${startDate}'`)
      } catch (_) {
        countPeriodo = 0
      }
    }

    const byStatus = []
    try {
      const rows = arrayOf(new DynamicModel({ status: '', count: 0 }))
      $app
        .db()
        .newQuery(
          'SELECT status, COUNT(*) as count FROM registration_leads GROUP BY status ORDER BY count DESC',
        )
        .all(rows)
      for (let i = 0; i < rows.length; i++) {
        byStatus.push({ status: rows[i].status, count: rows[i].count })
      }
    } catch (_) {}

    const bySource = []
    try {
      const rows = arrayOf(new DynamicModel({ source: '', count: 0 }))
      $app
        .db()
        .newQuery(
          'SELECT source, COUNT(*) as count FROM registration_leads GROUP BY source ORDER BY count DESC',
        )
        .all(rows)
      for (let i = 0; i < rows.length; i++) {
        bySource.push({ source: rows[i].source, count: rows[i].count })
      }
    } catch (_) {}

    const byType = []
    try {
      const rows = arrayOf(new DynamicModel({ type: '', count: 0 }))
      $app
        .db()
        .newQuery(
          'SELECT type, COUNT(*) as count FROM registration_leads GROUP BY type ORDER BY count DESC',
        )
        .all(rows)
      for (let i = 0; i < rows.length; i++) {
        byType.push({ type: rows[i].type, count: rows[i].count })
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
// (V MED não tem grupos de WhatsApp; agrupa leads por especialidade
//  registrada em metadata, que é o equivalente funcional aqui)
// ------------------------------------------------------------
routerAdd('GET', '/backend/v1/groups', (e) => {
  const blocked = guard(e)
  if (blocked) return blocked

  try {
    const records = $app.findRecordsByFilter('registration_leads', "id != ''", '-created', 2000, 0)
    const map = {}
    for (let i = 0; i < records.length; i++) {
      const r = records[i]
      const meta = r.get('metadata') || {}
      const key = meta.specialty || meta.category || r.getString('type') || 'sem_categoria'
      if (!map[key]) map[key] = { name: key, leads_count: 0, last_lead_at: '' }
      map[key].leads_count++
      const created = r.getString('created')
      if (created > map[key].last_lead_at) map[key].last_lead_at = created
    }

    const groups = []
    for (const k in map) groups.push(map[k])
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
    if (!isAdmin(e.auth)) return e.forbiddenError('Apenas administradores.')

    const raw = readSecret('maestro_integration_token')
    const status = readSecret('maestro_token_status') || 'active'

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
    if (!isAdmin(e.auth)) return e.forbiddenError('Apenas administradores.')

    const body = e.requestInfo().body || {}
    const action = String(body.action || '')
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
      const raw = 'mst_live_' + $security.randomString(32)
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
  const blocked = guard(e)
  if (blocked) return blocked

  try {
    const total = $app.countRecords('registration_leads')
    const byStatus = []
    try {
      const rows = arrayOf(new DynamicModel({ status: '', count: 0 }))
      $app
        .db()
        .newQuery(
          'SELECT status, COUNT(*) as count FROM registration_leads GROUP BY status ORDER BY count DESC',
        )
        .all(rows)
      for (let i = 0; i < rows.length; i++)
        byStatus.push({ status: rows[i].status, count: rows[i].count })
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
