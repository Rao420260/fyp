import pool from '../config/db.js'
import { withTransaction, notifyAdmins, readPaging, pagingInfo } from '../utils/db.js'

// Manager banne ki darkhwastein. Do jagah se aati hain:
//   source = 'signup'  -> kisi ne signup par "Manager" chuna (account band hai)
//   source = 'upgrade' -> pehle se Creator ne "Request Manager role" dabaya

function serverError(res, err) {
  console.error(err)
  res.status(500).json({ message: 'Something went wrong. Please try again.' })
}

function parseId(value) {
  const id = Number(value)
  return Number.isInteger(id) && id > 0 ? id : null
}

// ---------- Creator ----------

// Creator: "mujhe Manager banao"
export async function createRequest(req, res) {
  try {
    if (req.user.role !== 'creator') {
      return res.status(400).json({ message: 'Only content creators can request the manager role' })
    }
    const note = String((req.body || {}).note || '').trim()
    if (note.length > 200) {
      return res.status(400).json({ message: 'Message must be 200 characters or less' })
    }

    const [[me]] = await pool.query('SELECT name FROM users WHERE id = ?', [req.user.id])

    await withTransaction(async (conn) => {
      // FOR UPDATE: do dafa jaldi click karne par bhi sirf ek darkhwast bane
      await conn.query('SELECT id FROM users WHERE id = ? FOR UPDATE', [req.user.id])
      const [pending] = await conn.query(
        "SELECT id FROM role_requests WHERE user_id = ? AND status = 'pending'",
        [req.user.id]
      )
      if (pending.length > 0) throw new Error('ALREADY_PENDING')

      await conn.query(
        "INSERT INTO role_requests (user_id, requested_role, source, note) VALUES (?, 'manager', 'upgrade', ?)",
        [req.user.id, note || null]
      )
      await notifyAdmins(conn, 'role_request', `${me.name} requested the Manager role`)
    })

    res.status(201).json({ message: 'Request sent to the admin' })
  } catch (err) {
    if (err.message === 'ALREADY_PENDING') {
      return res.status(409).json({ message: 'You already have a request waiting for approval' })
    }
    serverError(res, err)
  }
}

// Login user ki sab se nayi darkhwast (sidebar me status dikhane ke liye)
export async function myLatestRequest(req, res) {
  try {
    const [rows] = await pool.query(
      `SELECT id, requested_role, status, note, created_at, reviewed_at
       FROM role_requests
       WHERE user_id = ?
       ORDER BY id DESC
       LIMIT 1`,
      [req.user.id]
    )
    res.json({ request: rows[0] || null })
  } catch (err) {
    serverError(res, err)
  }
}

// ---------- Admin ----------

export async function listRequests(req, res) {
  try {
    const paging = readPaging(req.query, 10, 50)
    const [[{ total }]] = await pool.query(
      "SELECT COUNT(*) AS total FROM role_requests WHERE status = 'pending'"
    )
    const [rows] = await pool.query(
      `SELECT r.id, r.requested_role, r.source, r.note, r.created_at,
              u.id AS user_id, u.name, u.email, u.role AS current_role
       FROM role_requests r
       JOIN users u ON u.id = r.user_id
       WHERE r.status = 'pending'
       ORDER BY r.id ASC
       LIMIT ? OFFSET ?`,
      [paging.limit, paging.offset]
    )
    res.json({ requests: rows, ...pagingInfo(total, paging) })
  } catch (err) {
    serverError(res, err)
  }
}

// Request ko lock karke lo; pending na ho to error
async function lockPendingRequest(conn, id) {
  const [rows] = await conn.query(
    `SELECT r.id, r.user_id, r.source, u.name
     FROM role_requests r
     JOIN users u ON u.id = r.user_id
     WHERE r.id = ? AND r.status = 'pending'
     FOR UPDATE`,
    [id]
  )
  if (rows.length === 0) throw new Error('NOT_PENDING')
  return rows[0]
}

function handleDecisionError(res, err) {
  if (err.message === 'NOT_PENDING') {
    return res.status(409).json({ message: 'This request was already handled or no longer exists' })
  }
  serverError(res, err)
}

export async function approveRequest(req, res) {
  try {
    const id = parseId(req.params.id)
    if (!id) return res.status(400).json({ message: 'Invalid request id' })

    const name = await withTransaction(async (conn) => {
      const request = await lockPendingRequest(conn, id)

      // Signup wala account khul jata hai; Creator wala Manager ban jata hai
      // (Agar Admin ne beech me role khud badal diya, jaise Admin bana diya, to usay neeche nahi laate)
      await conn.query(
        request.source === 'signup'
          ? "UPDATE users SET role = 'manager', account_status = 'active' WHERE id = ?"
          : "UPDATE users SET role = 'manager' WHERE id = ? AND role = 'creator'",
        [request.user_id]
      )
      await conn.query(
        "UPDATE role_requests SET status = 'approved', reviewed_by = ?, reviewed_at = UTC_TIMESTAMP() WHERE id = ?",
        [req.user.id, id]
      )
      const message =
        request.source === 'signup'
          ? 'Welcome! An admin approved your manager account'
          : 'Your request was approved. You are now a Manager'
      await conn.query(
        "INSERT INTO notifications (user_id, type, message) VALUES (?, 'role_approved', ?)",
        [request.user_id, message]
      )
      return request.name
    })

    res.json({ message: `${name} is now a Manager` })
  } catch (err) {
    handleDecisionError(res, err)
  }
}

export async function rejectRequest(req, res) {
  try {
    const id = parseId(req.params.id)
    if (!id) return res.status(400).json({ message: 'Invalid request id' })

    const reason = String((req.body || {}).reason || '').trim()
    if (reason.length > 200) {
      return res.status(400).json({ message: 'Reason must be 200 characters or less' })
    }

    const result = await withTransaction(async (conn) => {
      const request = await lockPendingRequest(conn, id)

      if (request.source === 'signup') {
        // Signup reject: account hi mita do, taake woh dobara signup kar sake.
        // (Pending account ki koi post ya kaam nahi hota; darkhwast CASCADE se mit jati hai.)
        await conn.query("DELETE FROM users WHERE id = ? AND account_status = 'pending'", [
          request.user_id,
        ])
        return { name: request.name, deleted: true }
      }

      await conn.query(
        "UPDATE role_requests SET status = 'rejected', reviewed_by = ?, reviewed_at = UTC_TIMESTAMP(), note = ? WHERE id = ?",
        [req.user.id, reason || null, id]
      )
      const message = reason
        ? `Your Manager role request was not approved: ${reason}`
        : 'Your Manager role request was not approved'
      await conn.query(
        "INSERT INTO notifications (user_id, type, message) VALUES (?, 'role_rejected', ?)",
        [request.user_id, message.slice(0, 250)]
      )
      return { name: request.name, deleted: false }
    })

    res.json({
      message: result.deleted
        ? `${result.name}'s signup was rejected and the account removed`
        : `${result.name}'s request was rejected`,
    })
  } catch (err) {
    handleDecisionError(res, err)
  }
}
