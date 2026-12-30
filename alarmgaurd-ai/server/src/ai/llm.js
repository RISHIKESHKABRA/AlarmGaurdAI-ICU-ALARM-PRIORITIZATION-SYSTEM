import { config } from '../config.js';

/** Calls any OpenAI-compatible /chat/completions endpoint. Throws on failure so the caller can fall back. */
export async function askLLM(system, messages) {
  const res = await fetch(`${config.ai.baseUrl}/chat/completions`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${config.ai.key}` },
    body: JSON.stringify({ model: config.ai.model, messages: [{ role: 'system', content: system }, ...messages] }),
    signal: AbortSignal.timeout(30_000),
  });
  if (!res.ok) throw new Error(`AI service answered ${res.status}`);
  const text = (await res.json()).choices?.[0]?.message?.content?.trim();
  if (!text) throw new Error('AI service returned an empty reply');
  return text;
}
