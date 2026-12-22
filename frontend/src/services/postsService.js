import api, { getErrorMessage } from './api'

export const API_ORIGIN = import.meta.env.VITE_API_URL || 'http://localhost:5000'

export function resolveMediaUrl(fileUrl) {
  if (!fileUrl) return ''
  if (fileUrl.startsWith('http://') || fileUrl.startsWith('https://')) return fileUrl
  return `${API_ORIGIN}${fileUrl}`
}

// Har function server ka saaf error message wala Error phenkta hai
async function request(promise) {
  try {
    const { data } = await promise
    return data
  } catch (error) {
    const err = new Error(getErrorMessage(error))
    err.status = error.response?.status
    err.code = error.response?.data?.code
    throw err
  }
}

// Page-wise list. Lautata hai: { posts, page, totalPages, total }
export async function listPosts({ status = '', page = 1, limit = 10 } = {}) {
  const params = { page, limit }
  if (status) params.status = status
  return request(api.get('/posts', { params }))
}

// Dashboard ke liye ginti aur haal ki posts
export async function getPostStats() {
  return request(api.get('/posts/stats'))
}

// Calendar: from/to JS Date
export async function getCalendarPosts(from, to) {
  const data = await request(
    api.get('/posts/calendar', { params: { from: from.toISOString(), to: to.toISOString() } })
  )
  return data.posts || []
}

export async function getPost(id) {
  const data = await request(api.get(`/posts/${id}`))
  return data.post
}

// scheduledFor: ISO waqt (UTC) ya null
export async function createPost({ title, content, platforms, scheduledFor }) {
  return request(api.post('/posts', { title, content, platforms, scheduledFor })) // { message, id }
}

export async function updatePost(id, { title, content, platforms, scheduledFor }) {
  return request(api.put(`/posts/${id}`, { title, content, platforms, scheduledFor }))
}

export async function deletePost(id) {
  return request(api.delete(`/posts/${id}`))
}

export async function submitPost(id) {
  return request(api.post(`/posts/${id}/submit`))
}

export async function uploadPostImage(postId, file) {
  const formData = new FormData()
  // postController.js me field name 'image' required hai
  formData.append('image', file)
  const data = await request(api.post(`/posts/${postId}/media`, formData))
  return data.media
}

export async function deletePostImage(postId, mediaId) {
  return request(api.delete(`/posts/${postId}/media/${mediaId}`))
}

// scheduledAt sirf tab bhejo jab manager waqt badal raha ho
export async function approvePost(id, { scheduledAt, comment } = {}) {
  return request(
    api.post(`/posts/${id}/approve`, {
      scheduledAt: scheduledAt || undefined,
      comment: comment || undefined,
    })
  )
}

export async function rejectPost(id, reason) {
  return request(api.post(`/posts/${id}/reject`, { reason }))
}

export async function cancelSchedule(id) {
  return request(api.post(`/posts/${id}/cancel`))
}

export async function retryPost(id) {
  return request(api.post(`/posts/${id}/retry`))
}

// AI: title/content behtar karo. Lautata hai { title, content }
export async function improveWithAI({ title, content, platforms }) {
  // AI ko waqt lag sakta hai, is liye lamba timeout
  return request(api.post('/ai/improve', { title, content, platforms }, { timeout: 45000 }))
}
