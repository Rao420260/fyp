import pool from '../config/db.js'
import { readPaging, pagingInfo } from '../utils/db.js'

const ROLES = ['creator', 'manager', 'admin']

// Team ke users, page-wise. "pending" Manager signup yahan nahi aate (woh Role Requests me hain)
export async function listUsers(req, res) {
  try {
    const paging = readPaging(req.query, 10, 50)
    const [[{ total }]] = await pool.query(
      "SELECT COUNT(*) AS total FROM users WHERE account_status = 'active'"
    )
    const [rows] = await pool.query(
      `SELECT id, name, email, role, is_active, created_at
       FROM users
       WHERE account_status = 'active'
       ORDER BY created_at DESC, id DESC
       LIMIT ? OFFSET ?`,
      [paging.limit, paging.offset]
    )
    res.json({ users: rows, ...pagingInfo(total, paging) })
  } catch (err) {
    console.error(err)
    res.status(500).json({ message: 'Failed to load users' })
  }
}

export async function updateUser(req, res) {
  try {
    const id = Number(req.params.id)
    if (!Number.isInteger(id) || id <= 0) {
      return res.status(400).json({ message: 'Invalid user id' })
    }

    const { role, is_active } = req.body || {}
    const updates = []
    const params = []

    if (role !== undefined) {
      if (!ROLES.includes(role)) {
        return res.status(400).json({ message: 'Invalid role' })
      }
      if (id === req.user.id && role !== 'admin') {
        return res.status(400).json({ message: 'You cannot remove your own admin role' })
      }
      updates.push('role = ?')
      params.push(role)
    }

    if (is_active !== undefined) {
      const activeFlag = is_active ? 1 : 0
      if (id === req.user.id && activeFlag === 0) {
        return res.status(400).json({ message: 'You cannot deactivate your own account' })
      }
      updates.push('is_active = ?')
      params.push(activeFlag)
    }

    if (updates.length === 0) {
      return res.status(400).json({ message: 'Nothing to update' })
    }

    params.push(id)
    // Pending signup yahan se nahi badalte; unke liye Role Requests me Approve/Reject hai
    const [result] = await pool.query(
      `UPDATE users SET ${updates.join(', ')} WHERE id = ? AND account_status = 'active'`,
      params
    )
    if (result.affectedRows === 0) {
      return res.status(404).json({ message: 'User not found' })
    }

    res.json({ message: 'User updated' })
  } catch (err) {
    console.error(err)
    res.status(500).json({ message: 'Failed to update user' })
  }
}
