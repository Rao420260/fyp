import fs from 'node:fs/promises'
import path from 'node:path'
import pool from '../config/db.js'
import { UPLOAD_DIR } from '../middleware/upload.js'
import { withTransaction, readPaging, pagingInfo } from '../utils/db.js'
import { parseTime, isFarEnoughAhead, toSqlUtc } from '../utils/time.js'

const PLATFORMS = ['facebook', 'instagram', 'linkedin']
const STATUSES = ['draft', 'pending', 'approved', 'rejected', 'scheduled', 'published', 'failed']
// Sirf in halat me creator edit, submit ya delete kar sakta hai.
// 'failed' bhi shamil hai taake publish fail hone wali post theek karke dobara bheji ja sake
const EDITABLE = ['draft', 'rejected', 'failed']
const MAX_IMAGES = 4
// Submit karte waqt publish time kam se kam itne minute aage ho (manager ko dekhne ka waqt)
const SUBMIT_MIN_MINUTES = 5

// ---------- Chhote helpers ----------

function serverError(res, err) {
  console.error(err)
  res.status(500).json({ message: 'Something went wrong. Please try again.' })
}

function parseId(value) {
  const id = Number(value)
  return Number.isInteger(id) && id > 0 ? id : null
}

// Frontend se aane wala data saaf karo
function readInput(body) {
  const title = String(body.title || '').trim()
  const content = String(body.content || '').trim()
  const platforms = Array.isArray(body.platforms)
    ? [...new Set(body.platforms.map(String))]
    : []
  // Publish waqt draft ke liye zaroori nahi; khali ho to null
  const scheduledFor = body.scheduledFor ? body.scheduledFor : null
  return { title, content, platforms, scheduledFor }
}

// Sahi ho to { input } (waqt SQL format me), warna { error }
function validate(raw) {
  const { title, content, platforms } = raw
  if (!title) return { error: 'Title is required' }
  if (title.length > 150) return { error: 'Title must be 150 characters or less' }
  if (!content) return { error: 'Post text is required' }
  if (content.length > 3000) return { error: 'Post text is too long (maximum 3000 characters)' }
  if (platforms.some((p) => !PLATFORMS.includes(p))) return { error: 'Invalid platform selected' }

  let scheduledFor = null
  if (raw.scheduledFor !== null) {
    const time = parseTime(raw.scheduledFor)
    if (time.error) return { error: time.error }
    scheduledFor = toSqlUtc(time.date)
  }
  return { input: { title, content, platforms, scheduledFor } }
}

// Timeline me ek entry likho
async function addHistory(conn, postId, from, to, userId, note) {
  await conn.query(
    'INSERT INTO post_status_history (post_id, from_status, to_status, changed_by, note) VALUES (?, ?, ?, ?, ?)',
    [postId, from, to, userId, note.slice(0, 250)]
  )
}

// Platform ke naam se connected account dhoondo (har platform ka pehla)
async function findAccounts(platforms) {
  if (platforms.length === 0) return { ids: [], missing: [] }
  const [rows] = await pool.query(
    "SELECT id, platform FROM social_accounts WHERE status = 'connected' AND platform IN (?) ORDER BY id",
    [platforms]
  )
  const byPlatform = new Map()
  for (const row of rows) {
    if (!byPlatform.has(row.platform)) byPlatform.set(row.platform, row.id)
  }
  const missing = platforms.filter((p) => !byPlatform.has(p))
  return { ids: [...byPlatform.values()], missing }
}

async function loadPost(id) {
  const [rows] = await pool.query(
    `SELECT p.id, p.author_id, p.title, p.content, p.status, p.scheduled_for,
            p.submitted_at, p.created_at, p.updated_at,
            u.name AS author_name,
            s.scheduled_at
     FROM posts p
     JOIN users u ON u.id = p.author_id
     LEFT JOIN schedules s ON s.post_id = p.id
     WHERE p.id = ?`,
    [id]
  )
  return rows[0]
}

// Kaun kaunsi post dekh sakta hai
function canView(user, post) {
  if (user.role === 'admin') return true
  if (user.role === 'creator') return post.author_id === user.id
  if (user.role === 'manager') return post.status !== 'draft'
  return false
}

// Wohi shart SQL me: list, stats aur calendar sab isi se chalte hain
function visibility(user) {
  if (user.role === 'creator') return { where: ['p.author_id = ?'], params: [user.id] }
  if (user.role === 'manager') return { where: ["p.status <> 'draft'"], params: [] }
  return { where: [], params: [] }
}

function whereSql(where) {
  return where.length ? 'WHERE ' + where.join(' AND ') : ''
}

// Post ki list ke har item ke liye platforms ka naam
const PLATFORMS_SQL = `(SELECT GROUP_CONCAT(sa.platform)
   FROM post_targets pt
   JOIN social_accounts sa ON sa.id = pt.social_account_id
   WHERE pt.post_id = p.id) AS platforms`

function withPlatformList(rows) {
  return rows.map((r) => ({ ...r, platforms: r.platforms ? r.platforms.split(',') : [] }))
}

// Creator ke liye: post uski apni ho aur edit ke qabil ho.
// Masla ho to jawab khud bhej deta hai aur null lautata hai.
async function loadOwnEditablePost(req, res) {
  const id = parseId(req.params.id)
  if (!id) {
    res.status(400).json({ message: 'Invalid post id' })
    return null
  }
  const post = await loadPost(id)
  if (!post || post.author_id !== req.user.id) {
    res.status(404).json({ message: 'Post not found' })
    return null
  }
  if (!EDITABLE.includes(post.status)) {
    res.status(409).json({ message: `A ${post.status} post cannot be changed` })
    return null
  }
  return post
}

async function removeUploadedFile(fileUrl) {
  await fs.unlink(path.join(UPLOAD_DIR, path.basename(fileUrl))).catch(() => {})
}

async function discardFile(file) {
  if (file) await fs.unlink(file.path).catch(() => {})
}

// ---------- Posts ----------

export async function createPost(req, res) {
  try {
    const { input, error } = validate(readInput(req.body || {}))
    if (error) return res.status(400).json({ message: error })

    const { ids, missing } = await findAccounts(input.platforms)
    if (missing.length > 0) {
      return res.status(400).json({ message: `No connected account for: ${missing.join(', ')}` })
    }

    const postId = await withTransaction(async (conn) => {
      const [result] = await conn.query(
        'INSERT INTO posts (author_id, title, content, scheduled_for) VALUES (?, ?, ?, ?)',
        [req.user.id, input.title, input.content, input.scheduledFor]
      )
      for (const accountId of ids) {
        await conn.query(
          'INSERT INTO post_targets (post_id, social_account_id) VALUES (?, ?)',
          [result.insertId, accountId]
        )
      }
      await addHistory(conn, result.insertId, null, 'draft', req.user.id, 'Post created')
      return result.insertId
    })

    res.status(201).json({ message: 'Draft saved', id: postId })
  } catch (err) {
    serverError(res, err)
  }
}

// Page-wise list: /posts?page=1&limit=10&status=pending
export async function listPosts(req, res) {
  try {
    const status = req.query.status ? String(req.query.status) : ''
    if (status && !STATUSES.includes(status)) {
      return res.status(400).json({ message: 'Invalid status filter' })
    }
    const paging = readPaging(req.query, 10, 50)

    const { where, params } = visibility(req.user)
    if (status) {
      where.push('p.status = ?')
      params.push(status)
    }

    const [[{ total }]] = await pool.query(
      `SELECT COUNT(*) AS total FROM posts p ${whereSql(where)}`,
      params
    )
    const [rows] = await pool.query(
      `SELECT p.id, p.title, p.content, p.status, p.scheduled_for, p.created_at, p.submitted_at,
              u.name AS author_name,
              s.scheduled_at,
              ${PLATFORMS_SQL}
       FROM posts p
       JOIN users u ON u.id = p.author_id
       LEFT JOIN schedules s ON s.post_id = p.id
       ${whereSql(where)}
       ORDER BY p.created_at DESC, p.id DESC
       LIMIT ? OFFSET ?`,
      [...params, paging.limit, paging.offset]
    )

    res.json({ posts: withPlatformList(rows), ...pagingInfo(total, paging) })
  } catch (err) {
    serverError(res, err)
  }
}

// Dashboard ke liye: ginti, haal hi ki posts, aane wali posts
export async function getStats(req, res) {
  try {
    const { where, params } = visibility(req.user)

    const [counts] = await pool.query(
      `SELECT p.status, COUNT(*) AS total FROM posts p ${whereSql(where)} GROUP BY p.status`,
      params
    )
    const byStatus = Object.fromEntries(STATUSES.map((s) => [s, 0]))
    let total = 0
    for (const row of counts) {
      byStatus[row.status] = row.total
      total += row.total
    }

    const [recent] = await pool.query(
      `SELECT p.id, p.title, p.status, p.scheduled_for, u.name AS author_name, s.scheduled_at,
              ${PLATFORMS_SQL}
       FROM posts p
       JOIN users u ON u.id = p.author_id
       LEFT JOIN schedules s ON s.post_id = p.id
       ${whereSql(where)}
       ORDER BY p.created_at DESC, p.id DESC
       LIMIT 5`,
      params
    )

    const upcomingWhere = [...where, "p.status = 'scheduled'"]
    const [upcoming] = await pool.query(
      `SELECT p.id, p.title, s.scheduled_at, ${PLATFORMS_SQL}
       FROM posts p
       JOIN schedules s ON s.post_id = p.id
       ${whereSql(upcomingWhere)}
       ORDER BY s.scheduled_at ASC
       LIMIT 4`,
      params
    )

    // Pichle 8 din me bani posts ka waqt; din ka hisab browser apne time zone me karta hai
    const weekWhere = [...where, 'p.created_at >= UTC_TIMESTAMP() - INTERVAL 8 DAY']
    const [week] = await pool.query(
      `SELECT p.created_at FROM posts p ${whereSql(weekWhere)}`,
      params
    )

    res.json({
      total,
      byStatus,
      recent: withPlatformList(recent),
      upcoming: withPlatformList(upcoming),
      createdThisWeek: week.map((r) => r.created_at),
    })
  } catch (err) {
    serverError(res, err)
  }
}

// Calendar ke liye: ek waqt ke darmiyan ki posts. /posts/calendar?from=...Z&to=...Z
// Publish waqt: approve ho chuki ho to schedule ka waqt, warna creator ka chuna hua waqt
export async function calendarPosts(req, res) {
  try {
    const from = parseTime(String(req.query.from || ''))
    const to = parseTime(String(req.query.to || ''))
    if (from.error || to.error || to.date <= from.date) {
      return res.status(400).json({ message: 'Give a valid from and to time' })
    }
    if (to.date - from.date > 62 * 24 * 60 * 60 * 1000) {
      return res.status(400).json({ message: 'Calendar range can be at most 62 days' })
    }

    const { where, params } = visibility(req.user)
    where.push("p.status <> 'rejected'")
    where.push('COALESCE(s.scheduled_at, p.scheduled_for) >= ?')
    where.push('COALESCE(s.scheduled_at, p.scheduled_for) < ?')
    params.push(toSqlUtc(from.date), toSqlUtc(to.date))

    const [rows] = await pool.query(
      `SELECT p.id, p.title, p.status, u.name AS author_name,
              COALESCE(s.scheduled_at, p.scheduled_for) AS publish_time,
              ${PLATFORMS_SQL}
       FROM posts p
       JOIN users u ON u.id = p.author_id
       LEFT JOIN schedules s ON s.post_id = p.id
       ${whereSql(where)}
       ORDER BY publish_time ASC
       LIMIT 500`,
      params
    )
    res.json({ posts: withPlatformList(rows) })
  } catch (err) {
    serverError(res, err)
  }
}

export async function getPost(req, res) {
  try {
    const id = parseId(req.params.id)
    if (!id) return res.status(400).json({ message: 'Invalid post id' })

    const post = await loadPost(id)
    if (!post || !canView(req.user, post)) {
      return res.status(404).json({ message: 'Post not found' })
    }

    const [platforms] = await pool.query(
      `SELECT sa.platform, sa.account_name, pt.publish_status, pt.error_message
       FROM post_targets pt
       JOIN social_accounts sa ON sa.id = pt.social_account_id
       WHERE pt.post_id = ?`,
      [id]
    )
    const [media] = await pool.query(
      'SELECT id, file_url, file_type FROM post_media WHERE post_id = ? ORDER BY id',
      [id]
    )
    const [history] = await pool.query(
      `SELECT h.from_status, h.to_status, h.note, h.changed_at, u.name AS changed_by
       FROM post_status_history h
       LEFT JOIN users u ON u.id = h.changed_by
       WHERE h.post_id = ?
       ORDER BY h.changed_at, h.id`,
      [id]
    )

    res.json({ post: { ...post, platforms, media, history } })
  } catch (err) {
    serverError(res, err)
  }
}

export async function updatePost(req, res) {
  try {
    const post = await loadOwnEditablePost(req, res)
    if (!post) return

    const { input, error } = validate(readInput(req.body || {}))
    if (error) return res.status(400).json({ message: error })

    const { ids, missing } = await findAccounts(input.platforms)
    if (missing.length > 0) {
      return res.status(400).json({ message: `No connected account for: ${missing.join(', ')}` })
    }

    await withTransaction(async (conn) => {
      // Rejected ya failed post edit karne par wapas draft ban jati hai
      const [result] = await conn.query(
        "UPDATE posts SET title = ?, content = ?, scheduled_for = ?, status = 'draft' WHERE id = ? AND status = ?",
        [input.title, input.content, input.scheduledFor, post.id, post.status]
      )
      if (result.affectedRows === 0) throw new Error('STATUS_CHANGED')
      await conn.query('DELETE FROM post_targets WHERE post_id = ?', [post.id])
      for (const accountId of ids) {
        await conn.query(
          'INSERT INTO post_targets (post_id, social_account_id) VALUES (?, ?)',
          [post.id, accountId]
        )
      }
      if (post.status !== 'draft') {
        const note = post.status === 'failed' ? 'Edited after failed publishing' : 'Edited after rejection'
        await addHistory(conn, post.id, post.status, 'draft', req.user.id, note)
      }
    })

    res.json({ message: 'Post updated' })
  } catch (err) {
    if (err.message === 'STATUS_CHANGED') {
      return res.status(409).json({ message: 'This post was changed by someone else. Please reload.' })
    }
    serverError(res, err)
  }
}

export async function deletePost(req, res) {
  try {
    const post = await loadOwnEditablePost(req, res)
    if (!post) return

    const [media] = await pool.query('SELECT file_url FROM post_media WHERE post_id = ?', [post.id])
    await pool.query('DELETE FROM posts WHERE id = ?', [post.id])
    for (const m of media) await removeUploadedFile(m.file_url)

    res.json({ message: 'Post deleted' })
  } catch (err) {
    serverError(res, err)
  }
}

export async function submitPost(req, res) {
  try {
    const post = await loadOwnEditablePost(req, res)
    if (!post) return

    const [[targets]] = await pool.query(
      'SELECT COUNT(*) AS total FROM post_targets WHERE post_id = ?',
      [post.id]
    )
    if (targets.total === 0) {
      return res.status(400).json({ message: 'Choose at least one platform before submitting' })
    }

    // Publish waqt Create Post par hi chuna jata hai, aur submit ke waqt zaroori hai
    if (!post.scheduled_for) {
      return res.status(400).json({ message: 'Pick a publish date and time before submitting' })
    }
    if (!isFarEnoughAhead(post.scheduled_for, SUBMIT_MIN_MINUTES)) {
      return res.status(400).json({
        message: `Publish time must be at least ${SUBMIT_MIN_MINUTES} minutes from now. Please pick a new time.`,
      })
    }

    const message = `${post.author_name} submitted "${post.title}" for approval`.slice(0, 250)

    await withTransaction(async (conn) => {
      const [result] = await conn.query(
        "UPDATE posts SET status = 'pending', submitted_at = UTC_TIMESTAMP() WHERE id = ? AND status = ?",
        [post.id, post.status]
      )
      if (result.affectedRows === 0) throw new Error('STATUS_CHANGED')
      await addHistory(conn, post.id, post.status, 'pending', req.user.id, 'Submitted for approval')
      // Har manager ko notification (bell icon ke liye)
      await conn.query(
        `INSERT INTO notifications (user_id, post_id, type, message)
         SELECT id, ?, 'submitted', ? FROM users
         WHERE role = 'manager' AND is_active = 1 AND account_status = 'active'`,
        [post.id, message]
      )
    })

    res.json({ message: 'Post submitted for approval' })
  } catch (err) {
    if (err.message === 'STATUS_CHANGED') {
      return res.status(409).json({ message: 'This post was changed by someone else. Please reload.' })
    }
    serverError(res, err)
  }
}

// ---------- Images ----------

export async function uploadMedia(req, res) {
  try {
    const post = await loadOwnEditablePost(req, res)
    if (!post) return discardFile(req.file)

    if (!req.file) {
      return res.status(400).json({ message: 'Please choose an image (field name: image)' })
    }

    const [[count]] = await pool.query(
      'SELECT COUNT(*) AS total FROM post_media WHERE post_id = ?',
      [post.id]
    )
    if (count.total >= MAX_IMAGES) {
      await discardFile(req.file)
      return res.status(400).json({ message: `A post can have at most ${MAX_IMAGES} images` })
    }

    const fileUrl = `/uploads/${req.file.filename}`
    const [result] = await pool.query(
      'INSERT INTO post_media (post_id, file_url, file_type, file_size) VALUES (?, ?, ?, ?)',
      [post.id, fileUrl, req.file.mimetype, req.file.size]
    )

    res.status(201).json({
      message: 'Image uploaded',
      media: { id: result.insertId, file_url: fileUrl, file_type: req.file.mimetype },
    })
  } catch (err) {
    await discardFile(req.file)
    serverError(res, err)
  }
}

export async function deleteMedia(req, res) {
  try {
    const post = await loadOwnEditablePost(req, res)
    if (!post) return

    const mediaId = parseId(req.params.mediaId)
    if (!mediaId) return res.status(400).json({ message: 'Invalid image id' })

    const [rows] = await pool.query(
      'SELECT id, file_url FROM post_media WHERE id = ? AND post_id = ?',
      [mediaId, post.id]
    )
    if (rows.length === 0) return res.status(404).json({ message: 'Image not found' })

    await pool.query('DELETE FROM post_media WHERE id = ?', [mediaId])
    await removeUploadedFile(rows[0].file_url)

    res.json({ message: 'Image removed' })
  } catch (err) {
    serverError(res, err)
  }
}
