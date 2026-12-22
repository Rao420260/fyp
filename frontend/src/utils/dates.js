// Waqt ke chhote helpers. Server UTC bhejta hai; dikhate hum user ke apne waqt me hain.

const pad = (n) => String(n).padStart(2, '0')

// Date -> <input type="datetime-local"> ka text (user ke apne waqt me)
export function toLocalInput(value) {
  if (!value) return ''
  const d = new Date(value)
  if (Number.isNaN(d.getTime())) return ''
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(
    d.getMinutes()
  )}`
}

// <input type="datetime-local"> ka text -> server ke liye ISO (UTC). Khali ho to null
export function localInputToIso(text) {
  if (!text) return null
  const d = new Date(text)
  return Number.isNaN(d.getTime()) ? null : d.toISOString()
}

// Abhi se `minutes` minute baad, input ke format me (picker ki "min" had ke liye)
export function localInputFromNow(minutes) {
  return toLocalInput(new Date(Date.now() + minutes * 60 * 1000))
}

// "22 Dec, 14:30" jaisa
export function formatDateTime(value) {
  if (!value) return ''
  const d = new Date(value)
  if (Number.isNaN(d.getTime())) return ''
  return d.toLocaleString('en-GB', {
    day: 'numeric',
    month: 'short',
    year: d.getFullYear() === new Date().getFullYear() ? undefined : 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })
}

export function isPast(value, marginMinutes = 0) {
  if (!value) return false
  return new Date(value).getTime() < Date.now() + marginMinutes * 60 * 1000
}
