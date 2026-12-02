import { backend } from '@/lib/backend';
import { retry } from '@/lib/utils';

export async function restUpsertConversation(payload: Record<string, unknown>) {
  const body = { ...payload };
  body.id ||= `conv_${crypto.randomUUID()}`;
  body.conversation_id ||= crypto.randomUUID();
  const save = async () => {
    const { data, error } = await backend.from('chat_conversations').upsert([body]).select();
    if (error) throw error;
    return data;
  };
  return retry(save, 3, 200);
}

export async function restInsertMessage(payload: Record<string, unknown> | Array<Record<string, unknown>>) {
  const save = async () => {
    const { data, error } = await backend.from('chat_messages').insert(payload).select();
    if (error) throw error;
    return data;
  };
  return retry(save, 3, 200);
}

export async function restPatchConversation(conversation_id: string, patch: Record<string, unknown>, session_id?: string) {
  const query = backend.from('chat_conversations').update(patch).eq('conversation_id', conversation_id);
  if (session_id) query.eq('session_id', session_id);
  const { data, error } = await query.select();
  if (error) throw error;
  return data;
}

export type ChatResponse = { reply: string; properties?: any[]; session_id?: string; error?: string } | null;

export async function fetchReply(payload: Record<string, unknown>, timeout = 15000): Promise<ChatResponse> {
  const controller = new AbortController();
  const timeoutId = window.setTimeout(() => controller.abort(), timeout);
  try {
    const response = await fetch('/api/functions/chat', {
      method: 'POST', credentials: 'include', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload), signal: controller.signal,
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(data.error || data.message || `Chat service unavailable (${response.status}).`);
    return data;
  } finally {
    window.clearTimeout(timeoutId);
  }
}
