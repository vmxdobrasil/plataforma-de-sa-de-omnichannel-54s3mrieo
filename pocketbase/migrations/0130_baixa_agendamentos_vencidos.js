migrate(
  (app) => {
    // B — V MED: baixa administrativa nos agendamentos vencidos.
    //
    // O `health-bi` apontou e a consulta confirma: 10 agendamentos na base,
    // TODOS em `scheduled`, sendo 8 com data já passada (abr, jun e jul/2026)
    // e apenas 2 no futuro (dez/2026). Todos com `valor = 0` e
    // `status_pagamento` vazio.
    //
    // Por que isso importa: `scheduled` em data passada distorce toda métrica.
    // A ocupação aparece como 100% agendada, o comparecimento como 0% — e não
    // dá para saber se houve atendimento ou abandono.
    //
    // POR QUE `cancelled` E NÃO `completed`:
    // marcar `completed` afirmaria que o atendimento aconteceu. Não sabemos. E
    // numa plataforma de saúde, inventar atendimento realizado é mais grave que
    // deixar o dado incompleto. `cancelled` com motivo explícito tira o registro
    // da fila sem afirmar fato clínico.
    //
    // O motivo fica gravado em `cancellation_reason`, então nada se perde: quem
    // olhar depois sabe exatamente o que aconteceu e por quê.
    const appointments = app.findCollectionByNameOrId('appointments')

    // Data de corte: hoje. Só toca no que já venceu.
    const agora = new Date()
    const hoje = agora.toISOString().slice(0, 19).replace('T', ' ')

    let lista = []
    try {
      lista = app.findRecordsByFilter(
        appointments.id,
        'status = {:s} && dateTime < {:d}',
        'dateTime',
        200,
        0,
        { s: 'scheduled', d: hoje },
      )
    } catch (_) {
      return
    }

    for (let i = 0; i < lista.length; i++) {
      const a = lista[i]
      a.set('status', 'cancelled')
      a.set(
        'cancellation_reason',
        'Baixa administrativa em 22/11/2026: data passada sem registro de comparecimento nem de valor. ' +
          'Não afirma que houve atendimento nem que houve falta — apenas retira da fila de agendados ' +
          'para que a métrica de ocupação reflita o presente.',
      )
      app.save(a)
    }
  },
  (app) => {
    // down: devolve os que receberam esta baixa específica para `scheduled`.
    let lista = []
    try {
      lista = app.findRecordsByFilter(
        'appointments',
        "status = 'cancelled' && cancellation_reason ~ 'Baixa administrativa em 22/11/2026'",
        '',
        200,
        0,
      )
    } catch (_) {
      return
    }
    for (let i = 0; i < lista.length; i++) {
      lista[i].set('status', 'scheduled')
      lista[i].set('cancellation_reason', '')
      app.save(lista[i])
    }
  },
)
