import { useCallback, useEffect, useState } from 'react'
import toast from 'react-hot-toast'
import { Check, X, Loader2 } from 'lucide-react'
import {
  listPosts,
  getPost,
  approvePost,
  rejectPost,
  resolveMediaUrl,
} from '../services/postsService'

// Default schedule time: abhi se 15 minutes baad (local datetime-local format)
function defaultScheduleInput() {
  const d = new Date(Date.now() + 15 * 60 * 1000)
  const pad = (n) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(
    d.getHours()
  )}:${pad(d.getMinutes())}`
}

export default function Approvals() {
  const [posts, setPosts] = useState([])
  const [mediaMap, setMediaMap] = useState({})
  const [scheduleMap, setScheduleMap] = useState({})
  const [commentMap, setCommentMap] = useState({})
  const [reasonMap, setReasonMap] = useState({})
  const [loading, setLoading] = useState(true)
  const [busyId, setBusyId] = useState(null)

  const loadPending = useCallback(async () => {
    setLoading(true)
    try {
      const pending = await listPosts('pending')
      setPosts(pending)

      const defaultTime = defaultScheduleInput()
      setScheduleMap((prev) => {
        const next = { ...prev }
        pending.forEach((p) => {
          if (!next[p.id]) next[p.id] = defaultTime
        })
        return next
      })

      // Har pending post ki attached images load karein
      const details = await Promise.all(
        pending.map((p) => getPost(p.id).catch(() => null))
      )
      const nextMedia = {}
      details.forEach((d) => {
        if (d) nextMedia[d.id] = d.media || []
      })
      setMediaMap(nextMedia)
    } catch (err) {
      toast.error(err.message)
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    loadPending()
  }, [loadPending])

  const handleApprove = async (postId) => {
    const rawTime = scheduleMap[postId]
    if (!rawTime) {
      toast.error('Please select a publish date and time')
      return
    }
    const parsed = new Date(rawTime)
    if (Number.isNaN(parsed.getTime())) {
      toast.error('Invalid date and time')
      return
    }

    setBusyId(postId)
    try {
      await approvePost(postId, {
        // approvalController.js ISO string with Z expect karta hai
        scheduledAt: parsed.toISOString(),
        comment: (commentMap[postId] || '').trim(),
      })
      toast.success('Post approved and scheduled!')
      setPosts((prev) => prev.filter((p) => p.id !== postId))
    } catch (err) {
      toast.error(err.message)
    } finally {
      setBusyId(null)
    }
  }

  const handleReject = async (postId) => {
    const reason = (reasonMap[postId] || '').trim()
    if (reason.length < 3) {
      toast.error('Please enter a rejection reason (at least 3 characters)')
      return
    }

    setBusyId(postId)
    try {
      await rejectPost(postId, reason)
      toast.success('Post rejected')
      setPosts((prev) => prev.filter((p) => p.id !== postId))
    } catch (err) {
      toast.error(err.message)
    } finally {
      setBusyId(null)
    }
  }

  if (loading) {
    return (
      <div className="flex h-48 items-center justify-center text-primary-600">
        <Loader2 size={28} className="animate-spin" />
      </div>
    )
  }

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-bold text-gray-900">Pending Approvals</h1>
        <p className="text-sm text-gray-500">
          Review submitted posts, set a publish schedule, or reject with feedback.
        </p>
      </div>

      {posts.length === 0 ? (
        <div className="rounded-xl border border-gray-200 bg-white p-8 text-center text-sm text-gray-500">
          No posts waiting for approval right now.
        </div>
      ) : (
        <div className="space-y-5">
          {posts.map((post) => {
            const images = mediaMap[post.id] || []
            return (
              <div
                key={post.id}
                className="space-y-4 rounded-xl border border-gray-200 bg-white p-6"
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <h2 className="text-lg font-semibold text-gray-900">{post.title}</h2>
                    <p className="text-xs text-gray-500">
                      Submitted by <span className="font-medium">{post.author_name}</span>
                      {post.platforms?.length > 0 &&
                        ` • Platforms: ${post.platforms.join(', ')}`}
                    </p>
                  </div>
                  <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-semibold text-amber-800">
                    Pending Review
                  </span>
                </div>

                <p className="whitespace-pre-wrap text-sm text-gray-700">{post.content}</p>

                {images.length > 0 && (
                  <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                    {images.map((m) => (
                      <img
                        key={m.id}
                        src={resolveMediaUrl(m.file_url)}
                        alt="Post attachment"
                        className="h-32 w-full rounded-lg border border-gray-200 object-cover"
                      />
                    ))}
                  </div>
                )}

                <div className="grid gap-4 border-t border-gray-100 pt-4 md:grid-cols-2">
                  {/* Approve + Schedule Box */}
                  <div className="space-y-2.5 rounded-lg bg-emerald-50/60 p-4">
                    <p className="text-xs font-semibold uppercase text-emerald-800">
                      Approve & Schedule
                    </p>
                    <div>
                      <label className="block text-xs font-medium text-gray-700">
                        Publish Date & Time
                      </label>
                      <input
                        type="datetime-local"
                        value={scheduleMap[post.id] || ''}
                        onChange={(e) =>
                          setScheduleMap((prev) => ({
                            ...prev,
                            [post.id]: e.target.value,
                          }))
                        }
                        className="mt-1 w-full rounded-lg border border-gray-300 bg-white px-3 py-1.5 text-xs"
                      />
                    </div>
                    <input
                      type="text"
                      maxLength={200}
                      value={commentMap[post.id] || ''}
                      onChange={(e) =>
                        setCommentMap((prev) => ({
                          ...prev,
                          [post.id]: e.target.value,
                        }))
                      }
                      placeholder="Optional approval comment..."
                      className="w-full rounded-lg border border-gray-300 bg-white px-3 py-1.5 text-xs"
                    />
                    <button
                      type="button"
                      disabled={busyId === post.id}
                      onClick={() => handleApprove(post.id)}
                      className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
                    >
                      <Check size={15} />
                      Approve & Schedule
                    </button>
                  </div>

                  {/* Reject Box */}
                  <div className="space-y-2.5 rounded-lg bg-red-50/60 p-4">
                    <p className="text-xs font-semibold uppercase text-red-800">
                      Reject Post
                    </p>
                    <div>
                      <label className="block text-xs font-medium text-gray-700">
                        Rejection Reason (Required)
                      </label>
                      <input
                        type="text"
                        maxLength={200}
                        value={reasonMap[post.id] || ''}
                        onChange={(e) =>
                          setReasonMap((prev) => ({
                            ...prev,
                            [post.id]: e.target.value,
                          }))
                        }
                        placeholder="e.g., Please update the call-to-action link"
                        className="mt-1 w-full rounded-lg border border-gray-300 bg-white px-3 py-1.5 text-xs"
                      />
                    </div>
                    <button
                      type="button"
                      disabled={busyId === post.id}
                      onClick={() => handleReject(post.id)}
                      className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg bg-red-600 px-4 py-2 text-xs font-semibold text-white hover:bg-red-700 disabled:opacity-50"
                    >
                      <X size={15} />
                      Reject Post
                    </button>
                  </div>
                </div>
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}