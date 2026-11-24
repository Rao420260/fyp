import pool from '../config/db.js'

const ROLES = ['creator', 'manager', 'admin']

export async function listUsers(req, res) {
  try {
    const [rows] = await pool.query(
      'SELECT id, name, email, role, is_active, created_at FROM users ORDER BY created_at DESC, id DESC'
    )
    res.json({ users: rows })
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
    const [result] = await pool.query(
      `UPDATE users SET ${updates.join(', ')} WHERE id = ?`,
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