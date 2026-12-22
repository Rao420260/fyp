// Google Gemini se baat karne ka ek hi jagah ka code.
// API key sirf backend ke .env me rehti hai; browser ko kabhi nahi milti.

const API_BASE = 'https://generativelanguage.googleapis.com/v1beta/models'
const TIMEOUT_MS = 30000

// Saaf, user ko dikhane layak error (status ke sath)
export class AiError extends Error {
  constructor(status, message) {
    super(message)
    this.status = status
  }
}

export function isAiConfigured() {
  return Boolean(process.env.GEMINI_API_KEY)
}

function modelName() {
  return process.env.GEMINI_MODEL || 'gemini-3.5-flash'
}

// Gemini ka jawab (text) nikaalo. "Soch" (thought) wale hisse chhor do.
function readText(data) {
  const parts = data?.candidates?.[0]?.content?.parts || []
  return parts
    .filter((p) => typeof p.text === 'string' && !p.thought)
    .map((p) => p.text)
    .join('')
    .trim()
}

// Jawab me se JSON nikaalo, chahe ```json ... ``` me lipta ho
export function parseJsonReply(text) {
  const cleaned = text.replace(/^```(?:json)?\s*/i, '').replace(/```\s*$/, '').trim()
  try {
    return JSON.parse(cleaned)
  } catch {
    const start = cleaned.indexOf('{')
    const end = cleaned.lastIndexOf('}')
    if (start !== -1 && end > start) {
      try {
        return JSON.parse(cleaned.slice(start, end + 1))
      } catch {
        // neeche error
      }
    }
    return null
  }
}

// Gemini ko bhejo aur JSON object wapas lo
export async function generateJson({ systemPrompt, userPrompt }) {
  if (!isAiConfigured()) {
    throw new AiError(503, 'AI is not set up yet. Add GEMINI_API_KEY to the backend .env file.')
  }

  let response
  try {
    response = await fetch(`${API_BASE}/${encodeURIComponent(modelName())}:generateContent`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-goog-api-key': process.env.GEMINI_API_KEY,
      },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: systemPrompt }] },
        contents: [{ role: 'user', parts: [{ text: userPrompt }] }],
        generationConfig: { responseMimeType: 'application/json' },
      }),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    })
  } catch (err) {
    if (err.name === 'TimeoutError') {
      throw new AiError(504, 'The AI took too long to answer. Please try again.')
    }
    console.error('[gemini] network error:', err.message)
    throw new AiError(502, 'Could not reach the AI service. Check your internet connection.')
  }

  const data = await response.json().catch(() => null)

  if (!response.ok) {
    const detail = data?.error?.message || `HTTP ${response.status}`
    console.error(`[gemini] ${response.status}: ${detail}`)
    if (response.status === 429) {
      throw new AiError(429, 'The AI is busy (limit reached). Please wait a minute and try again.')
    }
    if (response.status === 404) {
      throw new AiError(502, `AI model "${modelName()}" was not found. Check GEMINI_MODEL in .env.`)
    }
    if (/api key/i.test(detail) || response.status === 401 || response.status === 403) {
      throw new AiError(502, 'The Gemini API key is not valid. Check GEMINI_API_KEY in .env.')
    }
    throw new AiError(502, 'The AI could not answer right now. Please try again.')
  }

  const text = readText(data)
  const json = text ? parseJsonReply(text) : null
  if (!json || typeof json !== 'object') {
    const reason = data?.candidates?.[0]?.finishReason || data?.promptFeedback?.blockReason
    console.error('[gemini] unusable reply. finishReason:', reason, 'text:', text.slice(0, 300))
    if (reason === 'SAFETY' || reason === 'PROHIBITED_CONTENT' || data?.promptFeedback?.blockReason) {
      throw new AiError(422, 'The AI refused to write this post. Please change the text and try again.')
    }
    throw new AiError(502, 'The AI gave an answer we could not read. Please try again.')
  }
  return json
}
