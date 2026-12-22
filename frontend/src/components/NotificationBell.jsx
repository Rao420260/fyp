import { useCallback, useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import toast from 'react-hot-toast'
import { Bell, CheckCheck, Loader2 } from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import {
  fetchNotifications,
  markNotificationRead,
  markAllNotificationsRead,
} from '../services/notificationsService'

function formatTimeAgo(dateString) {
  if (!dateString) return ''
  const utc = dateString.endsWith('Z') ? dateString : `${dateString}Z`
  const date = new Date(utc)
  if (Number.isNaN(date.getTime())) return ''

  const diffSec = Math.floor((Date.now() - date.getTime()) / 1000)
  if (diffSec < 60) return 'Just now'
  const diffMin = Math.floor(diffSec / 60)
  if (diffMin < 60) return `${diffMin}m ago`
  const diffHr = Math.floor(diffMin / 60)
  if (diffHr < 24) return `${diffHr}h ago`
  return date.toLocaleDateString()
}

export default function NotificationBell() {
  const { role, refreshUser } = useAuth()
  const navigate = useNavigate()
  const dropdownRef = useRef(null)

  const [open, setOpen] = useState(false)
  const [notifications, setNotifications] = useState([])
  const [unreadCount, setUnreadCount] = useState(0)
  const [loading, setLoading] = useState(false)
  const [markingAll, setMarkingAll] = useState(false)

  const loadNotifications = useCallback(async (silent = false) => {
    if (!silent) setLoading(true)
    try {
      const res = await fetchNotifications()
      setNotifications(res.notifications)
      setUnreadCount(res.unreadCount)
      // Admin ne Manager bana diya? Menu foran naye role ke hisab se (logout ki zaroorat nahi)
      if (role === 'creator' && res.notifications.some((n) => n.type === 'role_approved' && !n.is_read)) {
        refreshUser()
      }
    } catch {
      // Background polling par bar-bar error toast na dikhayein
    } finally {
      if (!silent) setLoading(false)
    }
  }, [role, refreshUser])

  useEffect(() => {
    loadNotifications()
    const timer = setInterval(() => loadNotifications(true), 30000)
    return () => clearInterval(timer)
  }, [loadNotifications])

  useEffect(() => {
    function handleOutsideClick(e) {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target)) {
        setOpen(false)
      }
    }
    if (open) document.addEventListener('mousedown', handleOutsideClick)
    return () => document.removeEventListener('mousedown', handleOutsideClick)
  }, [open])

  const handleToggle = () => {
    const next = !open
    setOpen(next)
    if (next) loadNotifications()
  }

  const handleItemClick = async (item) => {
    if (!item.is_read) {
      try {
        await markNotificationRead(item.id)
        setNotifications((prev) =>
          prev.map((n) => (n.id === item.id ? { ...n, is_read: 1 } : n))
        )
        setUnreadCount((prev) => Math.max(0, prev - 1))
      } catch (err) {
        toast.error(err.message)
      }
    }

    setOpen(false)
    if (item.type === 'role_request' && role === 'admin') {
      navigate('/users?tab=requests')
    } else if (item.type === 'role_approved') {
      await refreshUser()
      navigate('/dashboard')
    } else if (item.type === 'submitted' && (role === 'manager' || role === 'admin')) {
      navigate('/approvals')
    } else if (item.post_id) {
      navigate('/posts')
    }
  }

  const handleMarkAllRead = async () => {
    setMarkingAll(true)
    try {
      await markAllNotificationsRead()
      setNotifications((prev) => prev.map((n) => ({ ...n, is_read: 1 })))
      setUnreadCount(0)
      toast.success('All notifications marked as read')
    } catch (err) {
      toast.error(err.message)
    } finally {
      setMarkingAll(false)
    }
  }

  return (
    <div className="relative" ref={dropdownRef}>
      <button
        type="button"
        onClick={handleToggle}
        aria-label="Notifications"
        className="relative rounded-lg p-2 text-gray-600 transition hover:bg-gray-100 hover:text-gray-900"
      >
        <Bell size={20} />
        {unreadCount > 0 && (
          <span className="absolute -right-0.5 -top-0.5 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-red-600 px-1 text-[10px] font-bold text-white">
            {unreadCount > 9 ? '9+' : unreadCount}
          </span>
        )}
      </button>

      {open && (
        <div className="absolute right-0 z-50 mt-2 w-80 overflow-hidden rounded-xl border border-gray-200 bg-white shadow-lg sm:w-96">
          <div className="flex items-center justify-between border-b border-gray-100 px-4 py-3">
            <h3 className="text-sm font-semibold text-gray-900">
              Notifications {unreadCount > 0 && `(${unreadCount})`}
            </h3>
            {unreadCount > 0 && (
              <button
                type="button"
                disabled={markingAll}
                onClick={handleMarkAllRead}
                className="inline-flex items-center gap-1 text-xs font-medium text-primary-600 hover:text-primary-700 disabled:opacity-50"
              >
                <CheckCheck size={14} />
                Mark all read
              </button>
            )}
          </div>

          <div className="max-h-80 divide-y divide-gray-100 overflow-y-auto">
            {loading ? (
              <div className="flex h-28 items-center justify-center text-primary-600">
                <Loader2 size={22} className="animate-spin" />
              </div>
            ) : notifications.length === 0 ? (
              <div className="p-6 text-center text-xs text-gray-500">
                No notifications yet.
              </div>
            ) : (
              notifications.map((item) => {
                const unread = !item.is_read
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleItemClick(item)}
                    className={`flex w-full items-start gap-3 px-4 py-3 text-left transition hover:bg-gray-50 ${
                      unread ? 'bg-primary-50/40' : 'bg-white'
                    }`}
                  >
                    <span
                      className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${
                        unread ? 'bg-primary-600' : 'bg-transparent'
                      }`}
                    />
                    <div className="min-w-0 flex-1">
                      <p
                        className={`text-xs ${
                          unread
                            ? 'font-semibold text-gray-900'
                            : 'font-normal text-gray-700'
                        }`}
                      >
                        {item.message}
                      </p>
                      <p className="mt-1 text-[11px] text-gray-400">
                        {formatTimeAgo(item.created_at)}
                      </p>
                    </div>
                  </button>
                )
              })
            )}
          </div>
        </div>
      )}
    </div>
  )
}