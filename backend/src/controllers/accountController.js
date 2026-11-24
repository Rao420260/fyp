import pool from '../config/db.js'

const PLATFORMS = ['facebook', 'instagram', 'linkedin']

export async function listAccounts(req, res) {
  try {
    const [rows] = await pool.query(
      `SELECT id, user_id, platform, account_name, external_account_id, status, connected_at
       FROM social_accounts
       ORDER BY platform ASC, id DESC`
    )
    res.json({ accounts: rows })
  } catch (err) {
    console.error(err)
    res.status(500).json({ message: 'Failed to load social accounts' })
  }
}

export async function connectAccount(req, res) {
  try {
    const platform = String((req.body || {}).platform || '').toLowerCase().trim()
    const accountName = String((req.body || {}).account_name || '').trim()

    if (!PLATFORMS.includes(platform)) {
      return res.status(400).json({ message: 'Invalid platform selected' })
    }
    if (!accountName) {
      return res.status(400).json({ message: 'Account or page name is required' })
    }
    if (accountName.length > 100) {
      return res.status(400).json({ message: 'Account name must be 100 characters or less' })
    }

    const externalId = `${platform}_${Date.now()}`
    const mockToken = `mock_token_${platform}_${req.user.id}_${Date.now()}`

    const [existing] = await pool.query(
      'SELECT id FROM social_accounts WHERE platform = ? LIMIT 1',
      [platform]
    )

    if (existing.length > 0) {
      await pool.query(
        `UPDATE social_accounts
         SET user_id = ?, account_name = ?, external_account_id = ?, access_token = ?, status = 'connected', connected_at = UTC_TIMESTAMP()
         WHERE id = ?`,
        [req.user.id, accountName, externalId, mockToken, existing[0].id]
      )
      return res.json({ message: `${platform} account connected`, id: existing[0].id })
    }

    const [result] = await pool.query(
      `INSERT INTO social_accounts (user_id, platform, account_name, external_account_id, access_token, status, connected_at)
       VALUES (?, ?, ?, ?, ?, 'connected', UTC_TIMESTAMP())`,
      [req.user.id, platform, accountName, externalId, mockToken]
    )

    res.status(201).json({ message: `${platform} account connected`, id: result.insertId })
  } catch (err) {
    console.error(err)
    res.status(500).json({ message: 'Failed to connect account' })
  }
}

export async function disconnectAccount(req, res) {
  try {
    const id = Number(req.params.id)
    if (!Number.isInteger(id) || id <= 0) {
      return res.status(400).json({ message: 'Invalid account id' })
    }

    const [result] = await pool.query(
      "UPDATE social_accounts SET status = 'disconnected', access_token = NULL WHERE id = ?",
      [id]
    )
    if (result.affectedRows === 0) {
      return res.status(404).json({ message: 'Account not found' })
    }

    res.json({ message: 'Account disconnected' })
  } catch (err) {
    console.error(err)
    res.status(500).json({ message: 'Failed to disconnect account' })
  }
}