import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import toast from 'react-hot-toast'
import { Plus, Send, Pencil, Trash2, Eye, X, Loader2, RotateCw, Ban } from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import {
  listPosts,
  getPost,
  submitPost,
  deletePost,
  retryPost,
  cancelSchedule,
  resolveMediaUrl,
} from '../services/postsService'
import Pagination from '../components/Pagination'
import { formatDateTime } from '../utils/dates'

const STATUS_TABS = [
  { id: '', label: 'All' },
  { id: 'draft', label: 'Draft' },
  { id: 'pending', label: 'Pending' },
  { id: 'scheduled', label: 'Scheduled' },
  { id: 'published', label: 'Published' },
  { id: 'rejected', label: 'Rejected' },
  { id: 'failed', label: 'Failed' },
]

const STATUS_BADGE = {
  draft: 'bg-gray-100 text-gray-700',
  pending: 'bg-amber-100 text-amber-800',
  approved: 'bg-blue-100 text-blue-700',
  scheduled: 'bg-indigo-100 text-indigo-700',
  published: 'bg-emerald-100 text-emerald-700',
  rejected: 'bg-red-100 text-red-700',
  failed: 'bg-rose-100 text-rose-800',
}

const PLATFORM_STATUS = {
  waiting: 'text-gray-500',
  published: 'text-emerald-700',
  failed: 'text-rose-700',
}

// Post ka waqt: approve ho chuki ho to schedule ka, warna creator ka chuna hua
function timeLabel(post) {
  if (post.scheduled_at && ['scheduled', 'published', 'failed'].includes(post.status)) {
    const word = post.status === 'published' ? 'Published for' : 'Scheduled'
    return `${word}: ${formatDateTime(post.scheduled_at)}`
  }
  if (post.scheduled_for) return `Planned for: ${formatDateTime(post.scheduled_for)}`
  return post.status === 'draft' ? 'No publish time yet' : ''
}

export default function Posts() {
  const { role } = useAuth()
  const canManage = role === 'manager' || role === 'admin'
  const [posts, setPosts] = useState([])
  const [statusFilter, setStatusFilter] = useState('')
  const [page, setPage] = useState(1)
  const [paging, setPaging] = useState({ totalPages: 1, total: 0 })
  const [loading, setLoading] = useState(true)
  const [busyId, setBusyId] = useState(null)
  const [selectedPost, setSelectedPost] = useState(null)

  const loadPosts = useCallback(async () => {
    setLoading(true)
    try {
      const data = await listPosts({ status: statusFilter, page })
      // Aakhri post delete hone se page khali ho jaye to pichla page
      if (data.posts.length === 0 && page > 1) {
        setPage(page - 1)
        return
      }
      setPosts(data.posts)
      setPaging({ totalPages: data.totalPages, total: data.total })
    } catch (err) {
      toast.error(err.message)
    } finally {
      setLoading(false)
    }
  }, [statusFilter, page])

  useEffect(() => {
    loadPosts()
  }, [loadPosts])

  const changeFilter = (status) => {
    setStatusFilter(status)
    setPage(1)
  }

  const handleOpenDetails = async (postId) => {
    try {
      const detail = await getPost(postId)
      setSelectedPost(detail)
    } catch (err) {
      toast.error(err.message)
    }
  }

  // Har button ka ek hi tareeqa: busy, kaam, toast, list dobara
  const runAction = async (postId, action, successMessage) => {
    setBusyId(postId)
    try {
      const data = await action()
      toast.success(successMessage || data?.message || 'Done')
      setSelectedPost(null)
      await loadPosts()
    } catch (err) {
      toast.error(err.message)
    } finally {
      setBusyId(null)
    }
  }

  const handleSubmit = (postId) => runAction(postId, () => submitPost(postId), 'Submitted for approval')

  const handleDelete = (postId) => {
    if (!window.confirm('Delete this post permanently?')) return
    runAction(postId, () => deletePost(postId), 'Post deleted')
  }

  const handleRetry = (postId) =>
    runAction(postId, async () => {
      const data = await retryPost(postId)
      // Thori der baad list dobara, taake "published" nazar aa jaye
      setTimeout(loadPosts, 3000)
      return data
    })

  const handleCancel = (postId) => {
    if (!window.confirm('Cancel this scheduled post and move it back to draft?')) return
    runAction(postId, () => cancelSchedule(postId), 'Schedule cancelled')
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Posts</h1>
          <p className="text-sm text-gray-500">Manage drafts, approvals, and scheduled posts.</p>
        </div>
        {role === 'creator' && (
          <Link
            to="/posts/new"
            className="inline-flex items-center gap-2 rounded-lg bg-primary-600 px-4 py-2 text-sm font-semibold text-white hover:bg-primary-700"
          >
            <Plus size={16} />
            Create Post
          </Link>
        )}
      </div>

      {/* Status filter tabs */}
      <div className="flex flex-wrap gap-2">
        {STATUS_TABS.filter((t) => !(role === 'manager' && t.id === 'draft')).map((tab) => (
          <button
            key={tab.id || 'all'}
            type="button"
            onClick={() => changeFilter(tab.id)}
            className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
              statusFilter === tab.id
                ? 'bg-primary-600 text-white'
                : 'border border-gray-200 bg-white text-gray-600 hover:bg-gray-50'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {loading ? (
        <div className="flex h-48 items-center justify-center text-primary-600">
          <Loader2 size={28} className="animate-spin" />
        </div>
      ) : posts.length === 0 ? (
        <div className="rounded-xl border border-gray-200 bg-white p-8 text-center text-sm text-gray-500">
          No posts found for this filter.
        </div>
      ) : (
        <div className="space-y-3">
          {posts.map((post) => {
            const editable = role === 'creator' && ['draft', 'rejected', 'failed'].includes(post.status)
            const busy = busyId === post.id
            const time = timeLabel(post)
            return (
              <div
                key={post.id}
                className="flex flex-col justify-between gap-4 rounded-xl border border-gray-200 bg-white p-5 sm:flex-row sm:items-center"
              >
                <div className="min-w-0 space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="text-base font-semibold text-gray-900">{post.title}</h2>
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-xs font-semibold capitalize ${
                        STATUS_BADGE[post.status] || 'bg-gray-100 text-gray-700'
                      }`}
                    >
                      {post.status}
                    </span>
                  </div>

                  <p className="line-clamp-2 text-sm text-gray-600">{post.content}</p>

                  <div className="flex flex-wrap items-center gap-3 text-xs text-gray-500">
                    <span>By {post.author_name}</span>
                    {post.platforms?.length > 0 && (
                      <span className="capitalize">Platforms: {post.platforms.join(', ')}</span>
                    )}
                    {time && <span className="font-medium text-indigo-600">{time}</span>}
                  </div>
                </div>

                <div className="flex shrink-0 flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => handleOpenDetails(post.id)}
                    className="inline-flex items-center gap-1 rounded-lg border border-gray-300 px-3 py-1.5 text-xs font-semibold text-gray-700 hover:bg-gray-50"
                  >
                    <Eye size={14} />
                    View
                  </button>

                  {/* Manager/Admin: failed post dobara publish */}
                  {canManage && post.status === 'failed' && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => handleRetry(post.id)}
                      className="inline-flex items-center gap-1 rounded-lg bg-rose-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-rose-700 disabled:opacity-50"
                    >
                      <RotateCw size={14} className={busy ? 'animate-spin' : ''} />
                      Retry
                    </button>
                  )}

                  {/* Manager/Admin: scheduled post ko rok kar draft */}
                  {canManage && post.status === 'scheduled' && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => handleCancel(post.id)}
                      className="inline-flex items-center gap-1 rounded-lg border border-red-200 px-3 py-1.5 text-xs font-semibold text-red-600 hover:bg-red-50 disabled:opacity-50"
                    >
                      <Ban size={14} />
                      Cancel schedule
                    </button>
                  )}

                  {editable && (
                    <>
                      <Link
                        to={`/posts/${post.id}/edit`}
                        className="inline-flex items-center gap-1 rounded-lg border border-gray-300 px-3 py-1.5 text-xs font-semibold text-gray-700 hover:bg-gray-50"
                      >
                        <Pencil size={14} />
                        Edit
                      </Link>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => handleSubmit(post.id)}
                        className="inline-flex items-center gap-1 rounded-lg bg-primary-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-primary-700 disabled:opacity-50"
                      >
                        <Send size={14} />
                        Submit
                      </button>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => handleDelete(post.id)}
                        title="Delete post"
                        className="inline-flex items-center gap-1 rounded-lg border border-red-200 px-2.5 py-1.5 text-xs font-semibold text-red-600 hover:bg-red-50 disabled:opacity-50"
                      >
                        <Trash2 size={14} />
                      </button>
                    </>
                  )}
                </div>
              </div>
            )
          })}
          <Pagination
            page={page}
            totalPages={paging.totalPages}
            total={paging.total}
            onChange={setPage}
            disabled={loading}
          />
        </div>
      )}

      {/* Post Details Modal */}
      {selectedPost && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
          onClick={() => setSelectedPost(null)}
        >
          <div
            className="max-h-[85vh] w-full max-w-2xl overflow-y-auto rounded-xl bg-white p-6 shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="text-lg font-bold text-gray-900">{selectedPost.title}</h3>
                <p className="text-xs text-gray-500">
                  Author: {selectedPost.author_name} • Status:{' '}
                  <span className="capitalize">{selectedPost.status}</span>
                  {timeLabel(selectedPost) && ` • ${timeLabel(selectedPost)}`}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedPost(null)}
                className="rounded-lg p-1 text-gray-500 hover:bg-gray-100"
              >
                <X size={18} />
              </button>
            </div>

            <p className="mt-4 whitespace-pre-wrap text-sm text-gray-700">{selectedPost.content}</p>

            {selectedPost.media?.length > 0 && (
              <div className="mt-4 grid grid-cols-2 gap-3">
                {selectedPost.media.map((m) => (
                  <img
                    key={m.id}
                    src={resolveMediaUrl(m.file_url)}
                    alt="Post media"
                    className="h-40 w-full rounded-lg border border-gray-200 object-cover"
                  />
                ))}
              </div>
            )}

            {/* Har platform ka haal (fail hua to wajah) */}
            {selectedPost.platforms?.length > 0 && (
              <div className="mt-5 border-t border-gray-100 pt-4">
                <h4 className="text-xs font-semibold uppercase tracking-wide text-gray-500">
                  Platforms
                </h4>
                <ul className="mt-2 space-y-1.5 text-xs">
                  {selectedPost.platforms.map((p) => (
                    <li key={p.platform} className="flex flex-wrap items-center gap-2">
                      <span className="font-semibold capitalize text-gray-800">{p.platform}</span>
                      <span className="text-gray-500">({p.account_name})</span>
                      <span className={`capitalize ${PLATFORM_STATUS[p.publish_status] || ''}`}>
                        {p.publish_status}
                      </span>
                      {p.error_message && <span className="text-rose-700">— {p.error_message}</span>}
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {selectedPost.history?.length > 0 && (
              <div className="mt-5 border-t border-gray-100 pt-4">
                <h4 className="text-xs font-semibold uppercase tracking-wide text-gray-500">
                  Status Timeline
                </h4>
                <ul className="mt-2 space-y-2 text-xs text-gray-600">
                  {selectedPost.history.map((item, idx) => (
                    <li key={idx} className="rounded-lg bg-gray-50 p-2.5">
                      <span className="font-semibold capitalize">{item.to_status}</span>
                      {item.changed_by ? ` by ${item.changed_by}` : ''} — {item.note}
                      <span className="ml-1 text-gray-400">({formatDateTime(item.changed_at)})</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  )
}
