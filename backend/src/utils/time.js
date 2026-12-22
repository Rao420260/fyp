// Waqt ke chhote helpers. Database me hamesha UTC jata hai.

const ISO_WITH_ZONE = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d{1,3})?)?(Z|[+-]\d{2}:\d{2})$/
const MINUTE = 60 * 1000
const YEAR = 365 * 24 * 60 * MINUTE

// JS Date -> MySQL DATETIME text (UTC), jaise "2026-11-20 10:00:00"
export function toSqlUtc(date) {
  return date.toISOString().slice(0, 19).replace('T', ' ')
}

// Browser se aaya waqt padho. Format: 2026-11-20T10:00:00Z (ya +05:00 ke sath)
// Lautata hai: { date } ya { error }
export function parseTime(value) {
  if (typeof value !== 'string' || !ISO_WITH_ZONE.test(value)) {
    return { error: 'Publish time must look like 2026-11-20T10:00:00Z' }
  }
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return { error: 'Publish time is not a valid date' }
  if (date.getTime() > Date.now() + YEAR) {
    return { error: 'Publish time cannot be more than 1 year ahead' }
  }
  return { date }
}

// Kya ye waqt kam se kam `minMinutes` minute baad ka hai?
export function isFarEnoughAhead(date, minMinutes) {
  return date.getTime() >= Date.now() + minMinutes * MINUTE
}
