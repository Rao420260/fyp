import pool from '../config/db.js'
import { withTransaction } from '../utils/db.js'
import { parseTime, isFarEnoughAhead, toSqlUtc } from '../utils/time.js'
import { runDuePosts, isSchedulerEnabled } from '../services/scheduler.js'

// Approve ke waqt publish time kam se kam itne minute aage ho
const APPROVE_MIN_MINUTES = 1

// ---------- Chhote helpers ----------

function serverError(res, err) {
  console.error(err)
  res.status(500).json({ message: 'Something went wrong. Please try again.' })
}

function parseId(value) {
  const id = Number(value)
  return Number.isInteger(id) && id > 0 ? id : null
}

async function addHistory(conn, postId, from, to, userId, note) {
  await conn.query(
    'INSERT INTO post_status_history (post_id, from_status, to_status, changed_by, note) VALUES (?, ?, ?, ?, ?)',
    [postId, from, to, userId, note.slice(0, 250)]
  )
}

async function recordDecision(conn, postId, reviewerId, decision, comment) {
  await conn.query(
    'INSERT INTO approvals (post_id, reviewer_id, decision, comment) VALUES (?, ?, ?, ?)',
    [postId, reviewerId, decision, comment]
  )
}

async function notifyAuthor(conn, post, type, message) {
  await conn.query(
    'INSERT INTO notifications (user_id, post_id, type, message) VALUES (?, ?, ?, ?)',
    [post.author_id, post.id, type, message.slice(0, 250)]
  )
}

async function loadPostById(req, res) {
  const id = parseId(req.params.id)
  if (!id) {
    res.status(400).json({ message: 'Invalid post id' })
    return null
  }
  const [rows] = await pool.query(
    'SELECT id, author_id, title, status, scheduled_for FROM posts WHERE id = ?',
    [id]
  )
  const post = rows[0]
  // Manager draft nahi dekh sakta, is liye draft "mili hi nahi"
  if (!post || post.status === 'draft') {
    res.status(404).json({ message: 'Post not found' })
    return null
  }
  return post
}

async function loadReviewablePost(req, res) {
  const post = await loadPostById(req, res)
  if (!post) return null
  if (post.status !== 'pending') {
    res.status(409).json({ message: `A ${post.status} post is not waiting for review` })
    return null
  }
  return post
}

function readComment(value) {
  const text = String(value || '').trim()
  return text || null
}

async function reviewerName(userId) {
  const [[reviewer]] = await pool.query('SELECT name FROM users WHERE id = ?', [userId])
  return reviewer ? reviewer.name : 'a manager'
}

// ---------- Approve ----------
// Publish waqt wohi hota hai jo Creator ne Create Post par chuna.
// Agar woh waqt guzar chuka ho, manager naya waqt bhejta hai (scheduledAt).

export async function approvePost(req, res) {
  try {
    const post = await loadReviewablePost(req, res)
    if (!post) return

    const body = req.body || {}
    const comment = readComment(body.comment)
    if (comment && comment.length > 200) {
      return res.status(400).json({ message: 'Comment must be 200 characters or less' })
    }

    let publishAt
    const changedByManager = Boolean(body.scheduledAt)
    if (changedByManager) {
      const time = parseTime(body.scheduledAt)
      if (time.error) return res.status(400).json({ message: time.error })
      publishAt = time.date
    } else if (post.scheduled_for) {
      publishAt = post.scheduled_for
    } else {
      return res.status(400).json({
        message: 'This post has no publish time. Please pick one.',
        code: 'TIME_REQUIRED',
      })
    }

    if (!isFarEnoughAhead(publishAt, APPROVE_MIN_MINUTES)) {
      return res.status(409).json({
        message: changedByManager
          ? 'Publish time must be at least 1 minute in the future'
          : 'The requested publish time has already passed. Please pick a new time.',
        code: 'TIME_PASSED',
      })
    }
    const publishSql = toSqlUtc(publishAt)
    const name = await reviewerName(req.user.id)

    await withTransaction(async (conn) => {
      const [result] = await conn.query(
        "UPDATE posts SET status = 'approved', scheduled_for = ? WHERE id = ? AND status = 'pending'",
        [publishSql, post.id]
      )
      if (result.affectedRows === 0) throw new Error('NOT_PENDING')

      await recordDecision(conn, post.id, req.user.id, 'approved', comment)
      await addHistory(conn, post.id, 'pending', 'approved', req.user.id, `Approved by ${name}`)

      await conn.query('DELETE FROM schedules WHERE post_id = ?', [post.id])
      await conn.query(
        'INSERT INTO schedules (post_id, scheduled_by, scheduled_at) VALUES (?, ?, ?)',
        [post.id, req.user.id, publishSql]
      )
      // Pichli koshish ke "failed" platform dobara "waiting"
      await conn.query(
        "UPDATE post_targets SET publish_status = 'waiting', error_message = NULL WHERE post_id = ? AND publish_status = 'failed'",
        [post.id]
      )
      await conn.query("UPDATE posts SET status = 'scheduled' WHERE id = ?", [post.id])
      await addHistory(
        conn,
        post.id,
        'approved',
        'scheduled',
        req.user.id,
        changedByManager
          ? `Scheduled for ${publishSql} UTC (time changed by ${name})`
          : `Scheduled for ${publishSql} UTC`
      )

      await notifyAuthor(
        conn,
        post,
        'approved',
        changedByManager
          ? `Your post "${post.title}" was approved with a new publish time`
          : `Your post "${post.title}" was approved and scheduled`
      )
    })

    res.json({ message: 'Post approved and scheduled' })
  } catch (err) {
    if (err.message === 'NOT_PENDING') {
      return res.status(409).json({ message: 'This post is no longer waiting for review' })
    }
    serverError(res, err)
  }
}

// ---------- Reject ----------

export async function rejectPost(req, res) {
  try {
    const post = await loadReviewablePost(req, res)
    if (!post) return

    const reason = String((req.body || {}).reason || '').trim()
    if (reason.length < 3) return res.status(400).json({ message: 'Rejection reason is required' })
    if (reason.length > 200) {
      return res.status(400).json({ message: 'Reason must be 200 characters or less' })
    }

    await withTransaction(async (conn) => {
      const [result] = await conn.query(
        "UPDATE posts SET status = 'rejected' WHERE id = ? AND status = 'pending'",
        [post.id]
      )
      if (result.affectedRows === 0) throw new Error('NOT_PENDING')

      await recordDecision(conn, post.id, req.user.id, 'rejected', reason)
      await addHistory(conn, post.id, 'pending', 'rejected', req.user.id, `Rejected: ${reason}`)
      await notifyAuthor(conn, post, 'rejected', `Your post "${post.title}" was rejected: ${reason}`)
    })

    res.json({ message: 'Post rejected' })
  } catch (err) {
    if (err.message === 'NOT_PENDING') {
      return res.status(409).json({ message: 'This post is no longer waiting for review' })
    }
    serverError(res, err)
  }
}

// ---------- Cancel Schedule ----------
// Scheduled post ko rok kar wapas draft. Creator waqt ya text badal kar dobara bhej sakta hai.

export async function cancelSchedule(req, res) {
  try {
    const post = await loadPostById(req, res)
    if (!post) return
    if (post.status !== 'scheduled') {
      return res.status(409).json({ message: 'Only scheduled posts can be cancelled' })
    }

    await withTransaction(async (conn) => {
      // Jo post isi waqt publish ho rahi ho usay beech me nahi rokte
      const [schedules] = await conn.query(
        'SELECT status FROM schedules WHERE post_id = ? FOR UPDATE',
        [post.id]
      )
      if (schedules[0]?.status === 'processing') throw new Error('PUBLISHING_NOW')

      const [result] = await conn.query(
        "UPDATE posts SET status = 'draft' WHERE id = ? AND status = 'scheduled'",
        [post.id]
      )
      if (result.affectedRows === 0) throw new Error('NOT_SCHEDULED')

      await conn.query('DELETE FROM schedules WHERE post_id = ?', [post.id])
      await addHistory(
        conn,
        post.id,
        'scheduled',
        'draft',
        req.user.id,
        'Schedule cancelled and moved back to draft'
      )
      await notifyAuthor(
        conn,
        post,
        'cancelled',
        `Schedule for "${post.title}" was cancelled and returned to draft`
      )
    })

    res.json({ message: 'Schedule cancelled' })
  } catch (err) {
    if (err.message === 'PUBLISHING_NOW') {
      return res.status(409).json({ message: 'This post is being published right now' })
    }
    if (err.message === 'NOT_SCHEDULED') {
      return res.status(409).json({ message: 'Only scheduled posts can be cancelled' })
    }
    serverError(res, err)
  }
}

// ---------- Retry (failed post) ----------
// Sirf un platforms par dobara publish jo fail hue the; jo publish ho chuke unhein nahi chheerte.
// Foran chalti hai, dobara approval ki zaroorat nahi.

export async function retryPost(req, res) {
  try {
    const post = await loadPostById(req, res)
    if (!post) return
    if (post.status !== 'failed') {
      return res.status(409).json({ message: 'Only failed posts can be retried' })
    }

    const name = await reviewerName(req.user.id)

    await withTransaction(async (conn) => {
      const [result] = await conn.query(
        "UPDATE posts SET status = 'scheduled' WHERE id = ? AND status = 'failed'",
        [post.id]
      )
      if (result.affectedRows === 0) throw new Error('NOT_FAILED')

      // Schedule ko dobara "abhi" par, koshishon ki ginti zero se
      const [updated] = await conn.query(
        "UPDATE schedules SET status = 'waiting', retry_count = 0, scheduled_at = UTC_TIMESTAMP(), scheduled_by = ? WHERE post_id = ?",
        [req.user.id, post.id]
      )
      if (updated.affectedRows === 0) {
        await conn.query(
          'INSERT INTO schedules (post_id, scheduled_by, scheduled_at) VALUES (?, ?, UTC_TIMESTAMP())',
          [post.id, req.user.id]
        )
      }
      await conn.query(
        "UPDATE post_targets SET publish_status = 'waiting', error_message = NULL WHERE post_id = ? AND publish_status = 'failed'",
        [post.id]
      )
      await addHistory(conn, post.id, 'failed', 'scheduled', req.user.id, `Retry started by ${name}`)
      await notifyAuthor(conn, post, 'retried', `Publishing of "${post.title}" is being retried`)
    })

    // Agle minute ka intezar kiye baghair foran publish ki koshish
    if (isSchedulerEnabled()) runDuePosts()

    res.json({ message: 'Retrying now. The post will be published in a moment.' })
  } catch (err) {
    if (err.message === 'NOT_FAILED') {
      return res.status(409).json({ message: 'Only failed posts can be retried' })
    }
    serverError(res, err)
  }
}
