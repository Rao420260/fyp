import { useCallback, useEffect, useMemo, useState } from 'react'
import toast from 'react-hot-toast'
import {
  ChevronLeft,
  ChevronRight,
  Calendar as CalendarIcon,
  Clock,
  Ban,
  X,
  Loader2,
} from 'lucide-react'
import api, { getErrorMessage } from '../services/api'
import { listPosts, getPost, resolveMediaUrl } from '../services/postsService'
import { useAuth } from '../context/AuthContext'

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']

const STATUS_PILL = {
  scheduled: 'bg-indigo-100 text-indigo-800 border-indigo-200',
  published: 'bg-emerald-100 text-emerald-800 border-emerald-200',
  failed: 'bg-rose-100 text-rose-800 border-rose-200',
}

function toLocalDateKey(dateObj) {
  const y = dateObj.getFullYear()
  const m = String(dateObj.getMonth() + 1).padStart(2, '0')
  const d = String(dateObj.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

function toLocalInputString(utcSqlOrIso) {
  if (!utcSqlOrIso) return ''
  const iso = utcSqlOrIso.endsWith('Z') ? utcSqlOrIso : `${utcSqlOrIso}Z`
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return ''
  const pad = (n) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(
    d.getHours()
  )}:${pad(d.getMinutes())}`
}

export default function Calendar() {
  const { role } = useAuth()
  const [posts, setPosts] = useState([])
  const [loading, setLoading] = useState(true)
  const [currentMonth, setCurrentMonth] = useState(() => {
    const now = new Date()
    return new Date(now.getFullYear(), now.getMonth(), 1)
  })
  const [selectedPost, setSelectedPost] = useState(null)
  const [newScheduleInput, setNewScheduleInput] = useState('')
  const [busyAction, setBusyAction] = useState(false)

  const loadCalendarPosts = useCallback(async () => {
    setLoading(true)
    try {
      const all = await listPosts()
      setPosts(all.filter((p) => Boolean(p.scheduled_at)))
    } catch (err) {
      toast.error(err.message)
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    loadCalendarPosts()
  }, [loadCalendarPosts])

  const postsByDate = useMemo(() => {
    const map = {}
    for (const post of posts) {
      const utcString = post.scheduled_at.endsWith('Z')
        ? post.scheduled_at
        : `${post.scheduled_at}Z`
      const dt = new Date(utcString)
      if (Number.isNaN(dt.getTime())) continue
      const key = toLocalDateKey(dt)
      if (!map[key]) map[key] = []
      map[key].push({ ...post, localDate: dt })
    }
    return map
  }, [posts])

  const calendarDays = useMemo(() => {
    const year = currentMonth.getFullYear()
    const month = currentMonth.getMonth()
    const firstWeekday = new Date(year, month, 1).getDay()
    const daysInMonth = new Date(year, month + 1, 0).getDate()

    const cells = []
    for (let i = 0; i < firstWeekday; i++) cells.push(null)
    for (let day = 1; day <= daysInMonth; day++) cells.push(new Date(year, month, day))
    while (cells.length % 7 !== 0) cells.push(null)
    return cells
  }, [currentMonth])

  const changeMonth = (offset) => {
    setCurrentMonth(
      (prev) => new Date(prev.getFullYear(), prev.getMonth() + offset, 1)
    )
  }

  const handleOpenPost = async (item) => {
    try {
      const detail = await getPost(item.id)
      setSelectedPost({ ...detail, scheduled_at: item.scheduled_at })
      setNewScheduleInput(toLocalInputString(item.scheduled_at))
    } catch (err) {
      toast.error(err.message)
    }
  }

  const handleReschedule = async () => {
    if (!selectedPost || !newScheduleInput) return
    const parsed = new Date(newScheduleInput)
    if (Number.isNaN(parsed.getTime())) {
      toast.error('Please pick a valid date and time')
      return
    }

    setBusyAction(true)
    try {
      await api.patch(`/posts/${selectedPost.id}/schedule`, {
        scheduledAt: parsed.toISOString(),
      })
      toast.success('Post rescheduled!')
      setSelectedPost(null)
      await loadCalendarPosts()
    } catch (err) {
      toast.error(getErrorMessage(err))
    } finally {
      setBusyAction(false)
    }
  }

  const handleCancelSchedule = async () => {
    if (!selectedPost) return
    if (!window.confirm('Cancel this scheduled post and move it back to draft?')) return

    setBusyAction(true)
    try {
      await api.post(`/posts/${selectedPost.id}/cancel`)
      toast.success('Schedule cancelled')
      setSelectedPost(null)
      await loadCalendarPosts()
    } catch (err) {
      toast.error(getErrorMessage(err))
    } finally {
      setBusyAction(false)
    }
  }

  const monthLabel = currentMonth.toLocaleString('default', {
    month: 'long',
    year: 'numeric',
  })
  const todayKey = toLocalDateKey(new Date())

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Content Calendar</h1>
          <p className="text-sm text-gray-500">
            View scheduled and published posts across the month.
          </p>
        </div>

        <div className="flex items-center gap-2 rounded-xl border border-gray-200 bg-white px-3 py-1.5">
          <button
            type="button"
            onClick={() => changeMonth(-1)}
            className="rounded-lg p-1.5 text-gray-600 hover:bg-gray-100"
          >
            <ChevronLeft size={16} />
          </button>
          <span className="min-w-[140px] text-center text-sm font-semibold text-gray-800">
            {monthLabel}
          </span>
          <button
            type="button"
            onClick={() => changeMonth(1)}
            className="rounded-lg p-1.5 text-gray-600 hover:bg-gray-100"
          >
            <ChevronRight size={16} />
          </button>
        </div>
      </div>

      {loading ? (
        <div className="flex h-64 items-center justify-center text-primary-600">
          <Loader2 size={28} className="animate-spin" />
        </div>
      ) : (
        <div className="overflow-hidden rounded-xl border border-gray-200 bg-white">
          <div className="grid grid-cols-7 border-b border-gray-200 bg-gray-50">
            {WEEKDAYS.map((day) => (
              <div
                key={day}
                className="py-2.5 text-center text-xs font-semibold uppercase tracking-wide text-gray-500"
              >
                {day}
              </div>
            ))}
          </div>

          <div className="grid grid-cols-7 divide-x divide-y divide-gray-100">
            {calendarDays.map((dateObj, idx) => {
              if (!dateObj) {
                return <div key={`empty-${idx}`} className="min-h-[115px] bg-gray-50/40" />
              }

              const key = toLocalDateKey(dateObj)
              const dayPosts = postsByDate[key] || []
              const isToday = key === todayKey

              return (
                <div key={key} className="min-h-[115px] p-2">
                  <div className="flex items-center justify-between">
                    <span
                      className={`inline-flex h-6 w-6 items-center justify-center rounded-full text-xs font-semibold ${
                        isToday ? 'bg-primary-600 text-white' : 'text-gray-700'
                      }`}
                    >
                      {dateObj.getDate()}
                    </span>
                    {dayPosts.length > 0 && (
                      <span className="text-[11px] text-gray-400">{dayPosts.length}</span>
                    )}
                  </div>

                  <div className="mt-1.5 space-y-1">
                    {dayPosts.map((item) => (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => handleOpenPost(item)}
                        className={`block w-full truncate rounded border px-1.5 py-1 text-left text-[11px] font-medium transition hover:opacity-85 ${
                          STATUS_PILL[item.status] ||
                          'border-gray-200 bg-gray-100 text-gray-700'
                        }`}
                      >
                        {item.localDate.toLocaleTimeString([], {
                          hour: '2-digit',
                          minute: '2-digit',
                        })}{' '}
                        · {item.title}
                      </button>
                    ))}
                  </div>
                </div>
              )
            })}
          </div>
        </div>
      )}

      {/* Post Details & Reschedule Modal */}
      {selectedPost && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="max-h-[85vh] w-full max-w-lg overflow-y-auto rounded-xl bg-white p-6 shadow-xl">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="text-lg font-bold text-gray-900">{selectedPost.title}</h3>
                <p className="mt-0.5 flex items-center gap-1.5 text-xs text-gray-500">
                  <CalendarIcon size={13} />
                  Status: <span className="font-semibold capitalize">{selectedPost.status}</span>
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

            <p className="mt-4 whitespace-pre-wrap text-sm text-gray-700">
              {selectedPost.content}
            </p>

            {selectedPost.media?.length > 0 && (
              <div className="mt-4 grid grid-cols-2 gap-3">
                {selectedPost.media.map((m) => (
                  <img
                    key={m.id}
                    src={resolveMediaUrl(m.file_url)}
                    alt="Scheduled media"
                    className="h-36 w-full rounded-lg border border-gray-200 object-cover"
                  />
                ))}
              </div>
            )}

            {/* Manager & Admin Reschedule / Cancel Controls */}
            {(role === 'manager' || role === 'admin') && selectedPost.status === 'scheduled' && (
              <div className="mt-5 space-y-3 border-t border-gray-100 pt-4">
                <p className="text-xs font-semibold uppercase text-gray-500">
                  Manage Schedule
                </p>
                <div className="flex flex-wrap items-center gap-2">
                  <input
                    type="datetime-local"
                    value={newScheduleInput}
                    onChange={(e) => setNewScheduleInput(e.target.value)}
                    className="rounded-lg border border-gray-300 px-3 py-1.5 text-xs"
                  />
                  <button
                    type="button"
                    disabled={busyAction}
                    onClick={handleReschedule}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-primary-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-primary-700 disabled:opacity-50"
                  >
                    <Clock size={14} />
                    Reschedule
                  </button>
                  <button
                    type="button"
                    disabled={busyAction}
                    onClick={handleCancelSchedule}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-red-200 px-3 py-1.5 text-xs font-semibold text-red-600 hover:bg-red-50 disabled:opacity-50"
                  >
                    <Ban size={14} />
                    Cancel Schedule
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  )
}