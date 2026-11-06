import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { toast } from 'sonner'
import pb from '@/lib/pocketbase/client'
import { Trash2, AlertTriangle, CheckCircle2, Mail, ShieldCheck, ArrowLeft } from 'lucide-react'

/**
 * Página PÚBLICA de exclusão de conta e dados.
 *
 * Exigência da Google Play (política de Dados do Usuário, desde 2023):
 * todo app com criação de conta precisa oferecer exclusão pela web,
 * acessível sem instalar o app e sem exigir login para LER as instruções.
 *
 * URL: https://www.vmedbrasil.com/excluir-conta
 */
export default function DeleteAccount() {
  const [email, setEmail] = useState('')
  const [reason, setReason] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [done, setDone] = useState(false)

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!email.trim()) {
      toast.error('Informe o e-mail da conta.')
      return
    }

    setSubmitting(true)
    try {
      // Registra a solicitação como lead/ticket interno (não cria conta).
      // O prazo de exclusão efetiva é de até 30 dias, conforme a política.
      await pb.collection('registration_leads').create({
        name: 'Solicitação de exclusão de conta',
        email: email.trim().toLowerCase(),
        phone: '',
        type: 'individual',
        status: 'pending',
        metadata: {
          kind: 'account_deletion_request',
          requested_at: new Date().toISOString(),
          reason: reason.trim(),
          source: 'web_deletion_page',
        },
      })

      setDone(true)
      toast.success('Solicitação registrada. Você receberá um retorno por e-mail.')
    } catch {
      // Se a criação automática falhar, orienta o pedido por e-mail
      toast.error(
        'Não foi possível registrar automaticamente. Envie um e-mail para privacidade@vmedbrasil.com.',
      )
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="max-w-3xl mx-auto px-4 py-10 space-y-6">
      <Link
        to="/"
        className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground"
      >
        <ArrowLeft className="h-4 w-4" /> Voltar ao início
      </Link>

      <div>
        <h1 className="text-3xl font-bold tracking-tight">Exclusão de conta e dados</h1>
        <p className="text-muted-foreground mt-2">
          Página pública do V MED BRASIL para solicitar a exclusão da sua conta e dos dados pessoais
          associados, em conformidade com a LGPD (Lei 13.709/2018) e com as políticas das lojas de
          aplicativos.
        </p>
      </div>

      <Alert className="border-amber-500/40 bg-amber-500/10">
        <AlertTriangle className="h-4 w-4" />
        <AlertTitle>O que acontece ao solicitar a exclusão</AlertTitle>
        <AlertDescription className="text-sm space-y-1 mt-1">
          <p>
            • A conta e os dados pessoais são excluídos em até <strong>30 dias corridos</strong>.
          </p>
          <p>
            • <strong>Dados excluídos:</strong> nome, e-mail, telefone, CPF, endereço, foto de
            perfil, histórico de consultas, agendamentos, receitas e exames vinculados à conta.
          </p>
          <p>
            • <strong>Dados mantidos por obrigação legal:</strong> registros fiscais e financeiros
            (guardados por 5 anos, conforme legislação tributária) e prontuário médico, cuja guarda
            é de 20 anos pelo CFM (Resolução 1.821/2007), mantidos de forma restrita e auditável.
          </p>
          <p>• Você receberá confirmação por e-mail quando a exclusão for concluída.</p>
        </AlertDescription>
      </Alert>

      {done ? (
        <Card className="border-emerald-500/40 bg-emerald-500/5">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-emerald-700">
              <CheckCircle2 className="h-5 w-5" /> Solicitação registrada
            </CardTitle>
            <CardDescription>
              Recebemos seu pedido para <strong>{email}</strong>. Nossa equipe de privacidade
              processará a exclusão em até 30 dias e responderá por e-mail.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <p className="text-sm text-muted-foreground">
              Precisa de algo imediato? Escreva para{' '}
              <a href="mailto:privacidade@vmedbrasil.com" className="text-primary hover:underline">
                privacidade@vmedbrasil.com
              </a>
              .
            </p>
          </CardContent>
        </Card>
      ) : (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Trash2 className="h-5 w-5 text-primary" /> Solicitar exclusão
            </CardTitle>
            <CardDescription>
              Informe o e-mail cadastrado. Não é necessário ter o aplicativo instalado.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="email">E-mail da conta *</Label>
                <Input
                  id="email"
                  type="email"
                  required
                  placeholder="seu@email.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor="reason">Motivo (opcional)</Label>
                <Textarea
                  id="reason"
                  rows={3}
                  placeholder="Conte, se quiser, por que está saindo."
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                />
              </div>

              <Button type="submit" disabled={submitting} className="gap-2">
                <Trash2 className="h-4 w-4" />
                {submitting ? 'Enviando...' : 'Solicitar exclusão da conta'}
              </Button>
            </form>
          </CardContent>
        </Card>
      )}

      <Card>
        <CardHeader>
          <CardTitle className="text-base flex items-center gap-2">
            <Mail className="h-4 w-4 text-primary" /> Também aceito por e-mail
          </CardTitle>
        </CardHeader>
        <CardContent className="text-sm text-muted-foreground space-y-2">
          <p>
            Envie a solicitação para{' '}
            <a href="mailto:privacidade@vmedbrasil.com" className="text-primary hover:underline">
              privacidade@vmedbrasil.com
            </a>{' '}
            com o assunto “Exclusão de conta” e o e-mail cadastrado.
          </p>
          <p className="flex items-start gap-2 pt-2 border-t">
            <ShieldCheck className="h-4 w-4 mt-0.5 text-primary shrink-0" />
            <span>
              Encarregado de Proteção de Dados (DPO): <strong>privacidade@vmedbrasil.com</strong> —
              resposta em até 15 dias, conforme a LGPD.
            </span>
          </p>
        </CardContent>
      </Card>

      <div className="text-xs text-muted-foreground">
        Veja também a{' '}
        <Link to="/politica-de-privacidade" className="text-primary hover:underline">
          Política de Privacidade
        </Link>{' '}
        e os{' '}
        <Link to="/termos-de-uso" className="text-primary hover:underline">
          Termos de Uso
        </Link>
        .
      </div>
    </div>
  )
}
