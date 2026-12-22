import { useCallback, useEffect, useState } from 'react'
import toast from 'react-hot-toast'
import { Check, X, Loader2, CalendarClock, AlertTriangle } from 'lucide-react'
import {
  listPosts,
  getPost,
  approvePost,
  rejectPost,
  resolveMediaUrl,
} from '../services/postsService'
import Pagination from '../components/Pagination'
import { formatDateTime, isPast, localInputToIso, localInputFromNow } from '../utils/dates'

export default function Approvals() {
  const [posts, setPosts] = useState([])
  const [page, setPage] = useState(1)
  const [paging, setPaging] = useState({ totalPages: 1, total: 0 })
  const [mediaMap, setMediaMap] = useState({})
  // Sirf tab bharte hain jab creator ka waqt guzar chuka ho (naya waqt)
  const [newTimeMap, setNewTimeMap] = useState({})
  // Server ne bataya ke waqt guzar gaya (pending rehte rehte)
  const [needsTime, setNeedsTime] = useState({})
  const [commentMap, setCommentMap] = useState({})
  const [reasonMap, setReasonMap] = useState({})
  const [loading, setLoading] = useState(true)
  const [busyId, setBusyId] = useState(null)

  const loadPending = useCallback(async () => {
    setLoading(true)
    try {
      const data = await listPosts({ status: 'pending', page })
      // Is page ki sab posts nipat gayin to pichla page
      if (data.posts.length === 0 && page > 1) {
        setPage(page - 1)
        return
      }
      setPosts(data.posts)
      setPaging({ totalPages: data.totalPages, total: data.total })

      // Har pending post ki attached images load karein
      const details = await Promise.all(data.posts.map((p) => getPost(p.id).catch(() => null)))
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
  }, [page])

  useEffect(() => {
    loadPending()
  }, [loadPending])

  const removeFromList = async () => {
    // List dobara lo taake agle page ki post upar aa jaye
    await loadPending()
  }

  const handleApprove = async (post) => {
    const askTime = needsTime[post.id] || !post.scheduled_for || isPast(post.scheduled_for, 1)
    let scheduledAt
    if (askTime) {
      scheduledAt = localInputToIso(newTimeMap[post.id])
      if (!scheduledAt) {
        toast.error('Please pick a new publish date and time')
        return
      }
      if (isPast(scheduledAt, 1)) {
        toast.error('Publish time must be at least 1 minute in the future')
        return
      }
    }

    setBusyId(post.id)
    try {
      await approvePost(post.id, {
        scheduledAt,
        comment: (commentMap[post.id] || '').trim(),
      })
      toast.success('Post approved and scheduled!')
      await removeFromList()
    } catch (err) {
      if (err.code === 'TIME_PASSED' || err.code === 'TIME_REQUIRED') {
        // Waqt guzar gaya: naya waqt chunne ka dabba dikhao
        setNeedsTime((prev) => ({ ...prev, [post.id]: true }))
      }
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
      await removeFromList()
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
          Review submitted posts. Approve to schedule them at the creator's chosen time, or reject
          with feedback.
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
            const timePassed =
              needsTime[post.id] || !post.scheduled_for || isPast(post.scheduled_for, 1)
            return (
              <div key={post.id} className="space-y-4 rounded-xl border border-gray-200 bg-white p-6">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <h2 className="text-lg font-semibold text-gray-900">{post.title}</h2>
                    <p className="text-xs text-gray-500">
                      Submitted by <span className="font-medium">{post.author_name}</span>
                      {post.platforms?.length > 0 && (
                        <span className="capitalize">{` • Platforms: ${post.platforms.join(', ')}`}</span>
                      )}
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
                  {/* Approve: creator ka chuna hua waqt */}
                  <div className="space-y-2.5 rounded-lg bg-emerald-50/60 p-4">
                    <p className="text-xs font-semibold uppercase text-emerald-800">Approve</p>

                    {post.scheduled_for && (
                      <p className="flex items-center gap-1.5 text-sm text-gray-800">
                        <CalendarClock size={15} className="text-emerald-700" />
                        Publish at{' '}
                        <span className={`font-semibold ${timePassed ? 'line-through opacity-60' : ''}`}>
                          {formatDateTime(post.scheduled_for)}
                        </span>
                      </p>
                    )}

                    {timePassed && (
                      <div className="space-y-1.5">
                        <p className="flex items-center gap-1 text-xs text-amber-700">
                          <AlertTriangle size={13} />
                          {post.scheduled_for
                            ? 'This time has passed. Pick a new publish time:'
                            : 'No publish time was set. Pick one:'}
                        </p>
                        <input
                          type="datetime-local"
                          value={newTimeMap[post.id] || ''}
                          min={localInputFromNow(1)}
                          onChange={(e) =>
                            setNewTimeMap((prev) => ({ ...prev, [post.id]: e.target.value }))
                          }
                          className="w-full rounded-lg border border-gray-300 bg-white px-3 py-1.5 text-xs"
                        />
                      </div>
                    )}

                    <input
                      type="text"
                      maxLength={200}
                      value={commentMap[post.id] || ''}
                      onChange={(e) => setCommentMap((prev) => ({ ...prev, [post.id]: e.target.value }))}
                      placeholder="Optional approval comment..."
                      className="w-full rounded-lg border border-gray-300 bg-white px-3 py-1.5 text-xs"
                    />
                    <button
                      type="button"
                      disabled={busyId === post.id}
                      onClick={() => handleApprove(post)}
                      className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
                    >
                      <Check size={15} />
                      Approve & Schedule
                    </button>
                  </div>

                  {/* Reject Box */}
                  <div className="space-y-2.5 rounded-lg bg-red-50/60 p-4">
                    <p className="text-xs font-semibold uppercase text-red-800">Reject Post</p>
                    <div>
                      <label className="block text-xs font-medium text-gray-700">
                        Rejection Reason (Required)
                      </label>
                      <input
                        type="text"
                        maxLength={200}
                        value={reasonMap[post.id] || ''}
                        onChange={(e) => setReasonMap((prev) => ({ ...prev, [post.id]: e.target.value }))}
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
          <Pagination page={page} totalPages={paging.totalPages} total={paging.total} onChange={setPage} />
        </div>
      )}
    </div>
  )
}
