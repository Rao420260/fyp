import pool from '../config/db.js'

// Kai database kaam ek saath: ya sab hon, ya koi nahi (transaction)
export async function withTransaction(work) {
  const conn = await pool.getConnection()
  try {
    await conn.beginTransaction()
    const result = await work(conn)
    await conn.commit()
    return result
  } catch (err) {
    await conn.rollback()
    throw err
  } finally {
    conn.release()
  }
}

// Har active Admin ko ek notification (bell icon ke liye)
export async function notifyAdmins(conn, type, message) {
  await conn.query(
    `INSERT INTO notifications (user_id, post_id, type, message)
     SELECT id, NULL, ?, ? FROM users
     WHERE role = 'admin' AND is_active = 1 AND account_status = 'active'`,
    [type, message.slice(0, 250)]
  )
}

// URL se aane wale page/limit ko saaf karo
export function readPaging(query, defaultLimit = 10, maxLimit = 50) {
  const page = Math.max(1, Number.parseInt(query.page, 10) || 1)
  const limit = Math.min(maxLimit, Math.max(1, Number.parseInt(query.limit, 10) || defaultLimit))
  return { page, limit, offset: (page - 1) * limit }
}

export function pagingInfo(total, { page, limit }) {
  return { page, limit, total, totalPages: Math.max(1, Math.ceil(total / limit)) }
}
