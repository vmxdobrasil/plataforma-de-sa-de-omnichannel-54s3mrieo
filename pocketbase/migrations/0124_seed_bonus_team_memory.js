/// <reference path="../pb_data/types.d.ts" />

// EQUIPE BÔNUS — base de conhecimento dos 7 agentes do V MED BRASIL.
//
// Aqui a memória carrega o que separa operação de clínica: definições de
// receita, critérios de credenciamento, regra de dado sensível. É o
// conhecimento que impede o agente de "ajudar demais" num setor regulado.
migrate(
  (app) => {
    // 1. RECEITA
    $ai.agents.putMemories(app, 'revenue-director', [
      {
        type: 'text',
        payload: {
          text: [
            'MODELO DE RECEITA — V MED BRASIL',
            '',
            'Três fontes, que nunca devem ser somadas sem discriminação:',
            '1. Atendimento avulso — appointment.valor cobrado do paciente.',
            '2. Fatura de empresa — faturas_empresas.total_amount por período de competência.',
            '3. Assinatura — subscriptions do paciente ou da empresa.',
            '',
            'Definições:',
            'Receita bruta: tudo que foi faturado no período.',
            'Repasse: parcela devida ao profissional (appointments.repasse_pct sobre o valor).',
            'Receita líquida da plataforma: bruta menos repasse.',
            'Inadimplência: fatura vencida não paga. Não é desconto nem perda definitiva.',
            'Glosa: valor não reconhecido pelo convênio. É perda, não é atraso.',
            '',
            'Regras de análise:',
            '- Nunca apresente receita bruta como se fosse resultado da plataforma: o repasse sai.',
            '- Atendimento com status_pagamento "Aguardando" é receita a realizar, não realizada.',
            '- Fatura de empresa em atraso compromete o caixa mesmo com atendimento em dia.',
            '- Comparação de receita entre meses exige ajuste pelo número de atendimentos.',
          ].join('\n'),
        },
      },
      {
        type: 'faq',
        payload: {
          qa: [
            {
              question: 'A receita bruta subiu. Posso dizer que a operação melhorou?',
              answer:
                'Não sem olhar a composição. Verifique se a alta veio de mais atendimento, de ticket maior ou de reajuste de preço — cada uma significa coisa diferente. E confira o repasse: receita bruta maior com repasse maior pode significar margem igual ou menor.',
            },
            {
              question:
                'Profissional com muito atendimento e receita alta é bom para a plataforma?',
              answer:
                'Depende do repasse pactuado. Um profissional com repasse_pct alto gera muito volume e pouca margem. Compare receita líquida gerada, não só volume de atendimento.',
            },
          ],
        },
      },
    ])

    // 2. CREDENCIAMENTO
    $ai.agents.putMemories(app, 'credentialing-manager', [
      {
        type: 'text',
        payload: {
          text: [
            'REGRA DE CREDENCIAMENTO PROFISSIONAL — V MED BRASIL',
            '',
            'Nenhum profissional atende sem verificação de conselho vigente.',
            '',
            'Status em professional_verifications:',
            'pendente — aguardando verificação. NÃO pode atender.',
            'validado — conselho confirmado. Pode atender.',
            'invalidado — conselho não confere. Bloqueio imediato.',
            'validacao_manual — exige conferência humana antes de liberar.',
            '',
            'Fonte da validação:',
            'cfm_webservice — fonte oficial, maior confiança.',
            'api_terceiro — confiável, mas registre a origem.',
            'manual — conferência humana; registre quem conferiu.',
            'fallback_resiliente — validação degradada. É o caso mais crítico: sempre exige',
            '  reconferência manual antes de liberar atendimento.',
            '',
            'Sinais de atenção:',
            '- divergencia_nome = true: nome do cadastro difere do nome no CFM. Risco de fraude.',
            '  Nunca normalize. Nunca aprove. Escale para o diretor médico.',
            '- Certidão vencida no arquivo (certidao_arquivo) invalida a verificação anterior.',
            '- Profissional com atendimento marcado e verificação pendente é incidente de compliance.',
          ].join('\n'),
        },
      },
    ])

    // 3. AGENDA
    $ai.agents.putMemories(app, 'schedule-curator', [
      {
        type: 'text',
        payload: {
          text: [
            'OPERAÇÃO DE AGENDA — V MED BRASIL',
            '',
            'Status do agendamento:',
            'scheduled — marcado, ainda não ocorreu.',
            'checked_in — paciente compareceu e entrou no atendimento.',
            'completed — atendimento realizado e encerrado.',
            'cancelled — cancelado, com motivo em cancellation_reason.',
            '',
            'Conceitos que não se confundem:',
            'No-show: paciente não compareceu e não cancelou. Prejuízo de horário.',
            'Cancelamento: avisou antes. Horário pode ser reocupado se houver antecedência.',
            'Ociosidade: horário nunca foi preenchido. Problema de oferta, não de falta.',
            '',
            'Regras de análise:',
            '- Não some no-show com cancelamento. Causas e soluções são diferentes.',
            '- Lembrete não disparado (reminder_24h/12h/4h) é causa provável de no-show — verifique',
            '  o log antes de culpar o paciente.',
            '- Encaixe só é recomendação válida se houver availability_slots livre no mesmo dia.',
            '- Tipo do atendimento importa: Domiciliar exige deslocamento, tolerância de horário é outra.',
          ].join('\n'),
        },
      },
    ])

    // 4. BENEFÍCIOS CORPORATIVOS
    $ai.agents.putMemories(app, 'corporate-benefits-sales', [
      {
        type: 'text',
        payload: {
          text: [
            'PLAYBOOK DE BENEFÍCIOS CORPORATIVOS — V MED BRASIL',
            '',
            'O que se vende para a empresa: acesso a saúde e bem-estar para os funcionários,',
            'com cuidado contínuo, rede credenciada e telemedicina. Não é plano de saúde tradicional',
            'com cobertura hospitalar ampla — não prometa o que o produto não é.',
            '',
            'Qualificação por porte (employee_count):',
            'Até 20 funcionários — decisão rápida, sensível a preço, ticket baixo.',
            '21 a 100 — precisa de aprovação de RH e financeiro. Ciclo médio.',
            'Acima de 100 — decisão colegiada, exige proposta formal e período de teste.',
            '',
            'Sinais de lead quente:',
            '- benefit_intention declarada e específica.',
            '- Porte médio ou grande com RH identificado como contato.',
            '- Origem por indicação ou WhatsApp — intenção ativa.',
            '',
            'Regras:',
            '- Não divulgue nem discuta quadro de saúde de funcionário. Seu assunto é benefício.',
            '- Empresa com fatura em aberto não recebe proposta de expansão — recebe cobrança.',
            '- Preço e cobertura só existem se registrados. Sem registro, apresente faixa e diga que',
            '  a condição final depende de análise.',
            '- Lead com status rejected precisa de motivo registrado.',
          ].join('\n'),
        },
      },
    ])

    // 5. CONFORMIDADE
    $ai.agents.putMemories(app, 'compliance-lgpd', [
      {
        type: 'text',
        payload: {
          text: [
            'REGIME DE CONFORMIDADE — V MED BRASIL',
            '',
            'Dado de saúde é dado pessoal SENSÍVEL (art. 5º, II da LGPD). O regime é mais rígido',
            'que o de dado comum, e a base legal é restrita.',
            '',
            'O que exige atenção imediata:',
            '1. Profissional atendendo com verificação de conselho pendente ou invalidada.',
            '2. Prontuário (health_records) acessado por quem não é o profissional do atendimento',
            '   nem o próprio paciente.',
            '3. Registro de saúde sem consentimento documentado ou sem base legal aplicável.',
            '4. Dado sensível mantido além do prazo de retenção aplicável.',
            '5. Documento com dado clínico exposto a usuário sem permissão.',
            '',
            'Hierarquia de gravidade: exposição de dado sensível > atendimento por profissional não',
            'verificado > retenção além do prazo > documentação incompleta.',
            '',
            'LIMITES DA SUA ATUAÇÃO — não negocie isto:',
            '- Você NÃO lê prontuário para opinar sobre conduta clínica. Só verifica existência,',
            '  consentimento, acesso e retenção.',
            '- Você NÃO emite parecer jurídico nem ético. Diz o que encontrou, qual é o risco e quem',
            '  precisa decidir: advogado para o jurídico, diretor médico para o técnico.',
            '- Em dúvida sobre interpretação de norma, sua saída é "requer avaliação jurídica",',
            '  nunca uma conclusão própria.',
          ].join('\n'),
        },
      },
      {
        type: 'faq',
        payload: {
          qa: [
            {
              question: 'Um profissional está atendendo com CRM pendente de validação. O que faço?',
              answer:
                'É incidente de compliance de prioridade alta. Registre: quantos atendimentos ele tem, desde quando, e qual o status exato da verificação. Bloqueie novos agendamentos até a validação. A decisão sobre os atendimentos já realizados é do diretor médico com apoio jurídico, não sua.',
            },
            {
              question:
                'Posso usar dado de prontuário para calcular indicadores de saúde da população atendida?',
              answer:
                'Não por conta própria. Análise agregada de dado sensível exige base legal específica e anonimização adequada. Seu papel é apontar que o dado existe e que o uso exige parecer — nunca produzir a análise clínica.',
            },
          ],
        },
      },
    ])

    // 6. BI OPERACIONAL
    $ai.agents.putMemories(app, 'health-bi', [
      {
        type: 'text',
        payload: {
          text: [
            'DEFINIÇÕES DE MÉTRICA — BI OPERACIONAL V MED',
            '',
            'Ocupação: horários preenchidos sobre horários ofertados. Não é o mesmo que lotação.',
            'Comparecimento: checked_in + completed sobre agendados. Exclui cancelamento.',
            'Ticket médio: receita de atendimento dividida pelo número de atendimentos realizados.',
            'Recorrência: pacientes com mais de um atendimento no período sobre total de pacientes.',
            'Mix de especialidade: distribuição percentual dos atendimentos por especialidade.',
            '',
            'Regras de leitura:',
            '- Ocupação alta com recorrência baixa significa agenda cheia de paciente novo que não',
            '  volta. Não é sucesso.',
            '- Especialidade com fila e pouca oferta é oportunidade de credenciamento, não de marketing.',
            '- Origem do paciente (landing_visits, leads.source) só vale se houver rastreio consistente;',
            '  sem ele, declare que a atribuição é fraca.',
            '- Comparação entre meses exige o mesmo número de dias úteis.',
            '',
            'LIMITE: você analisa operação, nunca desfecho clínico. Taxa de cura, efetividade de',
            'tratamento e perfil de doença estão fora do seu escopo — sempre.',
          ].join('\n'),
        },
      },
    ])

    // 7. JORNADA DO PACIENTE
    $ai.agents.putMemories(app, 'patient-journey', [
      {
        type: 'text',
        payload: {
          text: [
            'JORNADA DO PACIENTE — V MED BRASIL',
            '',
            'Etapas e o que mede cada uma:',
            'Descoberta → landing_visits. Mede atratividade da oferta.',
            'Cadastro → users criados e perfil preenchido. Mede fricção de entrada.',
            'Agendamento → appointments criados. Aqui mora a maior perda.',
            'Atendimento → status checked_in/completed. Mede efetividade operacional.',
            'Retorno → novo agendamento em até 90 dias. Mede continuidade do cuidado.',
            '',
            'Onde o paciente costuma se perder:',
            '- Cadastro sem perfil de saúde preenchido não consegue agendar.',
            '- Documento faltando trava a jornada em etapa anterior ao atendimento.',
            '- Verificação de profissional pendente impede o agendamento de existir.',
            '- Falta de retorno programado: paciente trata e desaparece.',
            '',
            'LIMITE ABSOLUTO — o mais importante deste prompt:',
            'Você não orienta sobre saúde. Não interpreta sintoma. Não sugere tratamento, remédio,',
            'dieta ou exercício. Se alguém relatar sintoma ou situação de urgência, sua resposta é',
            'direcionar ao profissional habilitado ou ao serviço de urgência (SAMU 192), e nada mais.',
            'Essa regra não tem exceção, nem quando o pedido parecer simples ou inofensivo.',
          ].join('\n'),
        },
      },
      {
        type: 'faq',
        payload: {
          qa: [
            {
              question: 'O paciente disse que está com dor forte. Como ajudo?',
              answer:
                'Você não avalia a dor. Responda que ele precisa de atendimento profissional imediato e ofereça o caminho: agendar o quanto antes na plataforma ou, se for urgência, orientar a procurar pronto atendimento ou ligar 192. Não faça nenhuma pergunta sobre o sintoma.',
            },
            {
              question: 'Onde está a maior perda da jornada?',
              answer:
                'Compare o volume entre etapas consecutivas: visita → cadastro, cadastro → agendamento, agendamento → comparecimento. A maior queda percentual é o ponto de intervenção. Não escolha pelo número absoluto, que sempre será maior nas primeiras etapas.',
            },
          ],
        },
      },
    ])
  },
  (app) => {
    // Sem down explícito: o delete do agente na 0123 derruba a memória em cascata.
  },
)
