import api, { getErrorMessage } from './api'

export async function fetchNotifications() {
  try {
    const { data } = await api.get('/notifications')
    const list = Array.isArray(data) ? data : data.notifications || []
    const unreadCount =
      typeof data.unreadCount === 'number'
        ? data.unreadCount
        : typeof data.unread_count === 'number'
          ? data.unread_count
          : list.filter((n) => !n.is_read).length

    return { notifications: list, unreadCount }
  } catch (error) {
    throw new Error(getErrorMessage(error))
  }
}

export async function markNotificationRead(id) {
  try {
    await api.patch(`/notifications/${id}/read`)
  } catch (error) {
    throw new Error(getErrorMessage(error))
  }
}

export async function markAllNotificationsRead() {
  try {
    await api.post('/notifications/read-all')
  } catch (error) {
    throw new Error(getErrorMessage(error))
  }
}