import jwt from 'jsonwebtoken'
import pool from '../config/db.js'

// Chowkidar 1: kya user login hai? (token sahi hai?)
// Har request par database se bhi check: user abhi bhi active hai aur uska role kya hai.
// Is tarah Admin ke role badalne ya account band karne ka asar foran hota hai.
export async function requireAuth(req, res, next) {
  const header = req.headers.authorization || ''
  const token = header.startsWith('Bearer ') ? header.slice(7) : null

  if (!token) {
    return res.status(401).json({ message: 'Please log in first' })
  }

  let payload
  try {
    payload = jwt.verify(token, process.env.JWT_SECRET)
  } catch {
    return res.status(401).json({ message: 'Invalid or expired token' })
  }

  try {
    const [rows] = await pool.query(
      'SELECT id, role, is_active, account_status FROM users WHERE id = ?',
      [payload.id]
    )
    const user = rows[0]
    if (!user || !user.is_active || user.account_status !== 'active') {
      return res.status(401).json({ message: 'This account is no longer active' })
    }
    req.user = { id: user.id, role: user.role }
    next()
  } catch (err) {
    console.error(err)
    res.status(500).json({ message: 'Something went wrong. Please try again.' })
  }
}

// Chowkidar 2: kya is role ko ijazat hai? (baad me use hoga)
export function requireRole(...roles) {
  return (req, res, next) => {
    if (!req.user || !roles.includes(req.user.role)) {
      return res.status(403).json({ message: 'You do not have permission to do this' })
    }
    next()
  }
}