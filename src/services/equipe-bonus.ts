import pb from '@/lib/pocketbase/client'
import { streamAgentChat } from '@/lib/skipAi'

export interface BonusAgent {
  slug: string
  name: string
  description: string
  tier: string
  tools_count: number
}

export interface DisplayMessage {
  id: string
  role: 'user' | 'assistant'
  content: string
  created: string
}

export interface StreamBonusResult {
  conversationId: string
  messageId: string
  content: string
}

export async function listBonusAgents(): Promise<BonusAgent[]> {
  const res = await pb.send('/backend/v1/equipe-bonus/agentes', { method: 'GET' })
  return res.data || []
}

export async function streamBonusChat(
  agentSlug: string,
  message: string,
  conversationId: string | null,
  onChunk: (delta: string, full: string) => void,
): Promise<StreamBonusResult> {
  const res = await fetch(`${import.meta.env.VITE_POCKETBASE_URL}/backend/v1/equipe-bonus/chat`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: pb.authStore.token,
    },
    body: JSON.stringify({
      agent_slug: agentSlug,
      message,
      conversation_id: conversationId,
    }),
  })

  const result = await streamAgentChat(res, {
    onChunk: (delta: string, full: string) => onChunk(delta, full),
  })

  return {
    conversationId: res.headers.get('X-Conversation-Id') ?? result.conversation_id,
    messageId: result.message_id,
    content: result.content,
  }
}
