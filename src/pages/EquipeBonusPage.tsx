import { useState, useRef, useEffect } from 'react'
import { Send, Loader2, Bot, User, Users, Zap, Brain, Wrench, ShieldAlert } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Textarea } from '@/components/ui/textarea'
import { Card, CardContent } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import {
  listBonusAgents,
  streamBonusChat,
  type BonusAgent,
  type DisplayMessage,
} from '@/services/equipe-bonus'

// Primeira pergunta sugerida de cada frente — o ponto de partida do trabalho.
const SUGESTOES: Record<string, string[]> = {
  'revenue-director': [
    'Qual a receita do mês por fonte?',
    'Existe divergência de repasse a profissional?',
    'Quais faturas de empresa estão em atraso?',
  ],
  'credentialing-manager': [
    'Quais profissionais estão pendentes de validação?',
    'Há divergência de nome entre cadastro e CFM?',
    'O que falta para liberar os pendentes?',
  ],
  'schedule-curator': [
    'Qual a taxa de no-show dos últimos 30 dias?',
    'Quais horários ficaram vagos e poderiam ter encaixe?',
    'Os lembretes estão sendo disparados?',
  ],
  'corporate-benefits-sales': [
    'Quais leads de empresa estão prontos para proposta?',
    'Onde o funil de benefícios perde mais lead?',
    'Qual o potencial de uma empresa de 80 funcionários?',
  ],
  'compliance-lgpd': [
    'Existe atendimento sem verificação de conselho válida?',
    'Há prontuário sem consentimento registrado?',
    'Qual o maior risco de compliance hoje?',
  ],
  'health-bi': [
    'Como está a ocupação por especialidade?',
    'Compare a recorrência dos últimos meses',
    'Onde há demanda alta com oferta baixa?',
  ],
  'patient-journey': [
    'Em qual etapa o paciente mais se perde?',
    'Quantos pacientes voltam em 90 dias?',
    'Quais cadastros estão incompletos e travam o agendamento?',
  ],
}

export default function EquipeBonusPage() {
  const [agents, setAgents] = useState<BonusAgent[]>([])
  const [loadingAgents, setLoadingAgents] = useState(true)
  const [selected, setSelected] = useState<BonusAgent | null>(null)
  const [messages, setMessages] = useState<DisplayMessage[]>([])
  const [input, setInput] = useState('')
  const [loading, setLoading] = useState(false)
  const [conversationId, setConversationId] = useState<string | null>(null)
  const scrollRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    listBonusAgents()
      .then((list) => {
        setAgents(list)
        if (list.length > 0) setSelected(list[0])
      })
      .catch(() => setAgents([]))
      .finally(() => setLoadingAgents(false))
  }, [])

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: 'smooth' })
  }, [messages])

  const trocarAgente = (agent: BonusAgent) => {
    setSelected(agent)
    setMessages([])
    setConversationId(null)
    setInput('')
  }

  const send = async (text: string) => {
    if (!text.trim() || loading || !selected) return
    const userMsg: DisplayMessage = {
      id: Date.now().toString(),
      role: 'user',
      content: text,
      created: new Date().toISOString(),
    }
    setMessages((prev) => [...prev, userMsg])
    setInput('')
    setLoading(true)

    const assistantId = Date.now().toString() + '-a'
    setMessages((prev) => [
      ...prev,
      { id: assistantId, role: 'assistant', content: '', created: new Date().toISOString() },
    ])

    try {
      const result = await streamBonusChat(selected.slug, text, conversationId, (_delta, full) => {
        setMessages((prev) => prev.map((m) => (m.id === assistantId ? { ...m, content: full } : m)))
      })
      setConversationId(result.conversationId)
    } catch (err) {
      setMessages((prev) =>
        prev.map((m) =>
          m.id === assistantId
            ? {
                ...m,
                content: 'Erro: ' + (err instanceof Error ? err.message : 'Falha na comunicação'),
              }
            : m,
        ),
      )
    } finally {
      setLoading(false)
    }
  }

  const sugestoes = selected ? SUGESTOES[selected.slug] || [] : []

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight flex items-center gap-2">
          <Users className="w-6 h-6 text-primary" /> Equipe Bônus
        </h1>
        <p className="text-sm text-muted-foreground mt-1">
          Sete agentes de operação, acesso, receita e conformidade
        </p>
      </div>

      <div className="flex items-start gap-2 rounded-lg border border-amber-300 bg-amber-50 p-3 text-xs text-amber-900">
        <ShieldAlert className="w-4 h-4 flex-shrink-0 mt-0.5" />
        <span>
          Estes agentes não realizam diagnóstico, prescrição ou orientação clínica. A decisão sobre
          saúde é sempre do profissional habilitado.
        </span>
      </div>

      <div className="grid md:grid-cols-[280px_1fr] gap-4">
        <div className="space-y-2">
          {loadingAgents && (
            <div className="flex items-center gap-2 text-muted-foreground text-sm p-3">
              <Loader2 className="w-4 h-4 animate-spin" /> Carregando equipe...
            </div>
          )}
          {!loadingAgents && agents.length === 0 && (
            <Card>
              <CardContent className="p-4 text-sm text-muted-foreground">
                Nenhum agente encontrado. Verifique se a migration da equipe foi aplicada.
              </CardContent>
            </Card>
          )}
          {agents.map((a) => (
            <button
              key={a.slug}
              onClick={() => trocarAgente(a)}
              className={`w-full text-left p-3 rounded-lg border transition-colors ${
                selected?.slug === a.slug
                  ? 'bg-primary/5 border-primary/40'
                  : 'bg-card border-border hover:bg-muted/50'
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <span className="font-medium text-sm">{a.name}</span>
                {a.tier === 'reasoning' ? (
                  <Brain className="w-4 h-4 text-purple-500 flex-shrink-0" />
                ) : (
                  <Zap className="w-4 h-4 text-amber-500 flex-shrink-0" />
                )}
              </div>
              <p className="text-xs text-muted-foreground mt-1 line-clamp-2">{a.description}</p>
              <div className="flex items-center gap-1 mt-2">
                <Wrench className="w-3 h-3 text-muted-foreground" />
                <span className="text-[11px] text-muted-foreground">{a.tools_count} coleções</span>
              </div>
            </button>
          ))}
        </div>

        <Card className="flex flex-col h-[calc(100vh-320px)] min-h-[420px]">
          {selected && (
            <div className="border-b px-4 py-3 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <span className="font-semibold truncate">{selected.name}</span>
                  <Badge variant={selected.tier === 'reasoning' ? 'secondary' : 'outline'}>
                    {selected.tier}
                  </Badge>
                </div>
                <p className="text-xs text-muted-foreground truncate">{selected.description}</p>
              </div>
              {messages.length > 0 && (
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => {
                    setMessages([])
                    setConversationId(null)
                  }}
                >
                  Nova conversa
                </Button>
              )}
            </div>
          )}

          <div ref={scrollRef} className="flex-1 overflow-y-auto space-y-4 p-4">
            {messages.length === 0 && selected && (
              <div className="text-center py-10">
                <Bot className="w-12 h-12 text-primary/60 mx-auto mb-4" />
                <p className="text-muted-foreground mb-6 text-sm">
                  Converse com {selected.name}. As perguntas abaixo são um ponto de partida.
                </p>
                <div className="flex flex-wrap gap-2 justify-center max-w-2xl mx-auto">
                  {sugestoes.map((p) => (
                    <Button
                      key={p}
                      variant="outline"
                      size="sm"
                      onClick={() => send(p)}
                      className="text-xs"
                    >
                      {p}
                    </Button>
                  ))}
                </div>
              </div>
            )}
            {messages.map((m) => (
              <div
                key={m.id}
                className={`flex gap-3 ${m.role === 'user' ? 'justify-end flex-row-reverse' : 'justify-start'}`}
              >
                <div
                  className={`flex-shrink-0 w-8 h-8 rounded-full flex items-center justify-center ${
                    m.role === 'user' ? 'bg-primary' : 'bg-muted'
                  }`}
                >
                  {m.role === 'user' ? (
                    <User className="w-4 h-4 text-primary-foreground" />
                  ) : (
                    <Bot className="w-4 h-4 text-muted-foreground" />
                  )}
                </div>
                <div
                  className={`max-w-[75%] rounded-lg p-3 ${
                    m.role === 'user'
                      ? 'bg-primary text-primary-foreground'
                      : 'bg-muted text-foreground'
                  }`}
                >
                  <p className="text-sm whitespace-pre-wrap">
                    {m.content || (loading && m.role === 'assistant' ? '...' : '')}
                  </p>
                </div>
              </div>
            ))}
          </div>

          <div className="border-t p-4 flex gap-2 items-end">
            <Textarea
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault()
                  send(input)
                }
              }}
              placeholder={selected ? `Pergunte para ${selected.name}...` : 'Selecione um agente'}
              className="resize-none min-h-[44px] max-h-32"
              rows={1}
              disabled={!selected}
            />
            <Button
              onClick={() => send(input)}
              disabled={loading || !input.trim() || !selected}
              size="icon"
              className="flex-shrink-0"
            >
              {loading ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Send className="w-4 h-4" />
              )}
            </Button>
          </div>
        </Card>
      </div>
    </div>
  )
}
