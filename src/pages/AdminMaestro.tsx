import { useEffect, useState } from 'react'
import pb from '@/lib/pocketbase/client'
import { AdminHeader } from '@/components/admin/AdminHeader'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Checkbox } from '@/components/ui/checkbox'
import { Separator } from '@/components/ui/separator'
import { toast } from 'sonner'
import {
  Bot,
  Check,
  Copy,
  RefreshCw,
  ShieldCheck,
  ExternalLink,
  KeyRound,
  Webhook,
  Activity,
  Ban,
  CheckCircle2,
  XCircle,
  AlertTriangle,
  Code2,
} from 'lucide-react'

const backendBaseUrl = (import.meta.env.VITE_POCKETBASE_URL || window.location.origin).replace(
  /\/$/,
  '',
)

const STEPS = [
  {
    id: 'step1',
    title: 'Passo 1: Ativar o conector MCP do Skip no painel do Maestro',
    description:
      'No Maestro (aba superior do Adapta One), abra Conectores → Skip → Conectar. A autorização usa OAuth 2.1 com sua conta Skip.',
    linkText: 'Abrir app.adapta.org',
    linkUrl: 'https://app.adapta.org',
  },
  {
    id: 'step2',
    title: 'Passo 2: Autorizar o acesso a este projeto',
    description:
      'No fluxo OAuth, selecione a organização e autorize o acesso aos projetos. O Maestro passa a enxergar apps e banco de dados da conta Skip.',
  },
  {
    id: 'step3',
    title: 'Passo 3: Testar pedindo dados reais ao Maestro',
    description:
      'No chat do Maestro, peça: "Liste os projetos da minha conta Skip" e depois "Consulte os leads do V MED BRASIL".',
  },
  {
    id: 'step4',
    title: 'Passo 4: Criar automação que envia leads via webhook',
    description:
      'Peça ao Maestro para enviar novos leads para a URL do webhook abaixo, no formato { "leads": [...] } com o token no header Authorization.',
  },
]

export default function AdminMaestro() {
  const [token, setToken] = useState('')
  const [maskedToken, setMaskedToken] = useState('sk-mst-••••••••')
  const [tokenStatus, setTokenStatus] = useState<'active' | 'revoked'>('active')
  const [loadingToken, setLoadingToken] = useState(true)
  const [busy, setBusy] = useState(false)
  const [revealed, setRevealed] = useState(false)

  const [completed, setCompleted] = useState<Record<string, boolean>>({})
  const [copied, setCopied] = useState<string | null>(null)
  const [testing, setTesting] = useState(false)
  const [testResult, setTestResult] = useState<{
    ok: boolean
    status: number
    title: string
    detail: string
    at: string
  } | null>(null)

  const webhookUrl = `${backendBaseUrl}/backend/v1/n8n-webhook`
  const leadsUrl = `${backendBaseUrl}/backend/v1/leads?limit=50`
  const countUrl = `${backendBaseUrl}/backend/v1/leads/count?periodo=hoje`
  const groupsUrl = `${backendBaseUrl}/backend/v1/groups`

  const payloadExample = `{
  "leads": [
    {
      "nome": "Maria Silva",
      "phone": "+5511999990000",
      "email": "maria@exemplo.com",
      "source": "maestro",
      "mensagem": "Quero conhecer o plano empresarial"
    }
  ]
}`

  const authHeader = () => (pb.authStore.token ? `Bearer ${pb.authStore.token}` : '')

  useEffect(() => {
    let mounted = true
    const load = async () => {
      try {
        if (pb.authStore.token) {
          const resp = await fetch(`${backendBaseUrl}/backend/v1/maestro-token/status`, {
            headers: { Authorization: authHeader() },
          })
          if (resp.ok) {
            const data = await resp.json()
            if (mounted) {
              setMaskedToken(data.masked_token || 'sk-mst-••••••••')
              setTokenStatus(data.status === 'revoked' ? 'revoked' : 'active')
              if (data.token) setToken(data.token)
            }
          }
        }
      } catch {
        // sem sessão/admin: painel mostra a máscara padrão
      }

      try {
        const states = await pb.collection('integration_state').getFullList({
          filter: "integration = 'maestro'",
        })
        if (mounted) {
          const map: Record<string, boolean> = {}
          states.forEach((s: any) => {
            if (s.step) map[s.step] = !!s.done_at
          })
          setCompleted(map)
        }
      } catch {
        // coleção pode ainda não existir
      }

      if (mounted) setLoadingToken(false)
    }
    load()
    return () => {
      mounted = false
    }
  }, [])

  const toggleStep = async (id: string) => {
    const next = !completed[id]
    setCompleted((prev) => ({ ...prev, [id]: next }))
    try {
      const existing = await pb
        .collection('integration_state')
        .getFirstListItem(`integration = 'maestro' && step = '${id}'`)
        .catch(() => null)
      if (existing) {
        await pb.collection('integration_state').update(existing.id, {
          done_at: next ? new Date().toISOString() : null,
        })
      } else {
        await pb.collection('integration_state').create({
          integration: 'maestro',
          step: id,
          done_at: next ? new Date().toISOString() : null,
        })
      }
    } catch {
      toast.error('Não foi possível salvar o progresso do checklist.')
    }
  }

  const copy = async (value: string, key: string) => {
    try {
      await navigator.clipboard.writeText(value)
      setCopied(key)
      setTimeout(() => setCopied(null), 2000)
      toast.success('Copiado!')
    } catch {
      toast.error('Não foi possível copiar. Selecione e copie manualmente.')
    }
  }

  const regenerate = async () => {
    if (
      !window.confirm(
        'Regenerar invalida o token atual imediatamente. O novo valor aparece uma única vez. Continuar?',
      )
    ) {
      return
    }
    setBusy(true)
    try {
      const resp = await fetch(`${backendBaseUrl}/backend/v1/maestro-token`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: authHeader() },
        body: JSON.stringify({ action: 'regenerate' }),
      })
      const data = await resp.json()
      if (!resp.ok || !data.success) throw new Error(data.error || 'Falha ao regenerar')
      setToken(data.token)
      setMaskedToken(data.masked_token)
      setTokenStatus('active')
      setRevealed(true)
      toast.success('Novo token gerado. Copie e guarde agora.')
    } catch (err: any) {
      toast.error(err?.message || 'Falha ao regenerar token.')
    } finally {
      setBusy(false)
    }
  }

  const revoke = async () => {
    if (!window.confirm('Revogar desativa o acesso do Maestro imediatamente (401). Continuar?'))
      return
    setBusy(true)
    try {
      const resp = await fetch(`${backendBaseUrl}/backend/v1/maestro-token`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: authHeader() },
        body: JSON.stringify({ action: 'revoke' }),
      })
      const data = await resp.json()
      if (!resp.ok || !data.success) throw new Error(data.error || 'Falha ao revogar')
      setTokenStatus('revoked')
      setToken('')
      setRevealed(false)
      toast.success('Token revogado.')
    } catch (err: any) {
      toast.error(err?.message || 'Falha ao revogar token.')
    } finally {
      setBusy(false)
    }
  }

  const testConnection = async () => {
    setTesting(true)
    setTestResult(null)
    try {
      const resp = await fetch(webhookUrl, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({
          leads: [
            {
              nome: 'Lead Teste Maestro (painel)',
              phone: '+5511999990001',
              email: 'teste-maestro@vmedbrasil.local',
              source: 'maestro',
              mensagem: 'Validação de conexão feita pelo painel admin',
              data: new Date().toISOString(),
            },
          ],
        }),
      })

      const data = await resp.json().catch(() => ({}))
      const at = new Date().toLocaleTimeString('pt-BR')

      if (resp.ok && data.success) {
        setTestResult({
          ok: true,
          status: resp.status,
          title: `Conexão aprovada (${resp.status})`,
          detail:
            data.created > 0
              ? 'Lead de teste criado. O webhook está recebendo dados do Maestro.'
              : 'Webhook respondeu OK (lead já existia, dedupe aplicado).',
          at,
        })
        toast.success('Webhook respondeu com sucesso!')
        if (!completed.step4) toggleStep('step4')
      } else {
        const detail =
          resp.status === 401
            ? 'Token ausente, inválido ou revogado. Verifique a credencial.'
            : resp.status === 400
              ? `Payload rejeitado: ${data.error || 'campos obrigatórios ausentes.'}`
              : resp.status >= 500
                ? 'Erro interno no backend. Veja os logs do Skip Cloud.'
                : data.error || `Retorno inesperado (${resp.status}).`
        setTestResult({
          ok: false,
          status: resp.status,
          title: `Falha na conexão (${resp.status})`,
          detail,
          at,
        })
        toast.error(`Falha ao testar (${resp.status}).`)
      }
    } catch (err: any) {
      setTestResult({
        ok: false,
        status: 0,
        title: 'Falha de rede',
        detail: err?.message || 'Não foi possível alcançar o backend.',
        at: new Date().toLocaleTimeString('pt-BR'),
      })
      toast.error('Falha de rede ao testar o webhook.')
    } finally {
      setTesting(false)
    }
  }

  const doneCount = STEPS.filter((s) => completed[s.id]).length

  return (
    <div className="space-y-6">
      <AdminHeader
        title="Integração Maestro (Adapta)"
        description="Conecte o agente de IA da Adapta ao V MED BRASIL via MCP do Skip e webhook de leads."
        icon={<Bot className="h-6 w-6" />}
        rightContent={
          <div className="flex items-center gap-2 text-white">
            <Badge variant="secondary" className="bg-white/20 text-white border-0">
              {doneCount}/4 passos
            </Badge>
            <Badge
              variant="secondary"
              className={
                tokenStatus === 'active'
                  ? 'bg-emerald-500/80 text-white border-0'
                  : 'bg-red-500/80 text-white border-0'
              }
            >
              {tokenStatus === 'active' ? 'Token ativo' : 'Token revogado'}
            </Badge>
          </div>
        }
      />

      {/* 1. CHECKLIST */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <ShieldCheck className="h-5 w-5 text-primary" />
            Guia de conexão
          </CardTitle>
          <CardDescription>
            Siga os passos na ordem. Marque cada um como concluído — o progresso fica salvo.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {STEPS.map((step, index) => (
            <div
              key={step.id}
              className={`rounded-xl border p-4 transition-colors ${
                completed[step.id] ? 'bg-primary/5 border-primary/30' : 'bg-muted/30'
              }`}
            >
              <div className="flex items-start gap-3">
                <Checkbox
                  checked={!!completed[step.id]}
                  onCheckedChange={() => toggleStep(step.id)}
                  className="mt-1"
                />
                <div className="flex-1">
                  <p
                    className={`font-medium ${
                      completed[step.id] ? 'line-through text-muted-foreground' : ''
                    }`}
                  >
                    {index + 1}. {step.title.replace(/^Passo \d+: /, '')}
                  </p>
                  <p className="text-sm text-muted-foreground mt-1">{step.description}</p>
                  {step.linkUrl && (
                    <a
                      href={step.linkUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 text-sm text-primary hover:underline mt-2"
                    >
                      <ExternalLink className="h-3.5 w-3.5" />
                      {step.linkText}
                    </a>
                  )}
                </div>
              </div>
            </div>
          ))}
        </CardContent>
      </Card>

      {/* 2. DADOS DE CONEXÃO */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Webhook className="h-5 w-5 text-primary" />
            Dados de conexão
          </CardTitle>
          <CardDescription>
            É esta URL que as automações do Maestro vão chamar para enviar leads.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div>
            <Label className="text-xs font-semibold uppercase text-muted-foreground">
              URL do webhook de leads
            </Label>
            <div className="flex flex-col sm:flex-row gap-2 mt-1.5">
              <Input readOnly value={webhookUrl} className="font-mono text-xs" />
              <Button
                variant="outline"
                onClick={() => copy(webhookUrl, 'webhook')}
                className="gap-1.5 shrink-0"
              >
                {copied === 'webhook' ? (
                  <>
                    <Check className="h-4 w-4 text-emerald-600" /> Copiado
                  </>
                ) : (
                  <>
                    <Copy className="h-4 w-4" /> Copiar
                  </>
                )}
              </Button>
            </div>
          </div>

          <div className="flex flex-col sm:flex-row gap-2">
            <Button onClick={testConnection} disabled={testing} className="gap-1.5">
              <Activity className={`h-4 w-4 ${testing ? 'animate-spin' : ''}`} />
              {testing ? 'Testando...' : 'Testar Conexão'}
            </Button>
          </div>

          {testResult && (
            <div
              className={`rounded-lg border p-3 text-sm ${
                testResult.ok
                  ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-700'
                  : 'bg-destructive/10 border-destructive/30 text-destructive'
              }`}
            >
              <div className="flex items-center gap-2 font-semibold">
                {testResult.ok ? (
                  <CheckCircle2 className="h-4 w-4" />
                ) : (
                  <XCircle className="h-4 w-4" />
                )}
                {testResult.title}
                <span className="ml-auto text-xs font-normal opacity-70">{testResult.at}</span>
              </div>
              <p className="mt-1 text-xs opacity-90">{testResult.detail}</p>
            </div>
          )}

          <Separator />

          <div>
            <div className="flex items-center justify-between">
              <Label className="text-xs font-semibold uppercase text-muted-foreground">
                Formato do payload aceito
              </Label>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => copy(payloadExample, 'payload')}
                className="gap-1.5 text-xs"
              >
                {copied === 'payload' ? (
                  <Check className="h-3.5 w-3.5 text-emerald-600" />
                ) : (
                  <Copy className="h-3.5 w-3.5" />
                )}
                Copiar exemplo
              </Button>
            </div>
            <pre className="mt-2 rounded-lg bg-slate-950 text-slate-100 p-3 text-[11px] overflow-x-auto">
              {payloadExample}
            </pre>
            <p className="text-xs text-muted-foreground mt-2">
              Campo obrigatório: <code>nome</code>. Informe ao menos <code>phone</code> ou{' '}
              <code>email</code>. Duplicatas por telefone/e-mail são atualizadas, não duplicadas.
            </p>
          </div>
        </CardContent>
      </Card>

      {/* 3. CREDENCIAL DEDICADA */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <KeyRound className="h-5 w-5 text-primary" />
            Credencial dedicada do Maestro
          </CardTitle>
          <CardDescription>
            Token separado do login de administrador, com acesso apenas de leitura a leads,
            contagens e agrupamentos. Guarde-o nos Segredos do Skip Cloud do Maestro com o nome{' '}
            <code>MAESTRO_READ_TOKEN</code>.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex items-start gap-2 rounded-lg border border-amber-500/30 bg-amber-500/10 p-3 text-xs text-amber-800">
            <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
            <span>
              Este token permite apenas <strong>LEITURA</strong> (leads, contagens e agrupamentos).
              Ele não cria, edita nem apaga registros, e não dá acesso a configurações do painel.
            </span>
          </div>

          <div>
            <Label className="text-xs font-semibold uppercase text-muted-foreground">
              Token de integração
            </Label>
            <div className="flex flex-col sm:flex-row gap-2 mt-1.5">
              <Input
                readOnly
                value={loadingToken ? 'Carregando...' : revealed ? token : maskedToken}
                className="font-mono text-xs select-all"
              />
              <Button
                variant="outline"
                onClick={() => copy(token, 'token')}
                disabled={loadingToken || !token || tokenStatus === 'revoked'}
                className="gap-1.5 shrink-0"
              >
                {copied === 'token' ? (
                  <>
                    <Check className="h-4 w-4 text-emerald-600" /> Copiado
                  </>
                ) : (
                  <>
                    <Copy className="h-4 w-4" /> Copiar
                  </>
                )}
              </Button>
              <Button
                variant="secondary"
                onClick={regenerate}
                disabled={loadingToken || busy}
                className="gap-1.5 shrink-0"
              >
                <RefreshCw className={`h-4 w-4 ${busy ? 'animate-spin' : ''}`} />
                Regenerar
              </Button>
              <Button
                variant="ghost"
                onClick={revoke}
                disabled={loadingToken || busy || tokenStatus === 'revoked'}
                className="gap-1.5 shrink-0 text-destructive hover:bg-destructive/10"
              >
                <Ban className="h-4 w-4" />
                Revogar
              </Button>
            </div>
          </div>

          <Separator />

          <div className="space-y-2">
            <Label className="text-xs font-semibold uppercase text-muted-foreground">
              Endpoints de leitura disponíveis
            </Label>
            {[
              { label: 'Últimos leads (?limit= e ?source=)', value: leadsUrl, key: 'leads' },
              { label: 'Contagem (?periodo=hoje|7d|30d)', value: countUrl, key: 'count' },
              { label: 'Agrupamentos por especialidade', value: groupsUrl, key: 'groups' },
            ].map((ep) => (
              <div
                key={ep.key}
                className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 rounded-lg border bg-muted/40 p-2.5"
              >
                <div className="min-w-0">
                  <p className="text-xs font-medium">{ep.label}</p>
                  <code className="text-[11px] text-muted-foreground font-mono break-all">
                    GET {ep.value}
                  </code>
                </div>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => copy(ep.value, ep.key)}
                  className="gap-1 text-xs shrink-0 self-end sm:self-auto"
                >
                  {copied === ep.key ? (
                    <Check className="h-3 w-3 text-emerald-600" />
                  ) : (
                    <Copy className="h-3 w-3" />
                  )}
                  Copiar
                </Button>
              </div>
            ))}
          </div>

          <div className="rounded-lg bg-muted/50 border p-3 text-xs text-muted-foreground flex items-start gap-2">
            <Code2 className="h-4 w-4 shrink-0 mt-0.5" />
            <span>
              Todos os endpoints exigem o header{' '}
              <code className="font-mono">Authorization: Bearer &lt;token&gt;</code>. Sem token, a
              resposta é 401.
            </span>
          </div>
        </CardContent>
      </Card>
    </div>
  )
}
