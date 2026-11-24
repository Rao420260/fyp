import api, { getErrorMessage } from './api'

export const API_ORIGIN = import.meta.env.VITE_API_URL || 'http://localhost:5000'

export function resolveMediaUrl(fileUrl) {
  if (!fileUrl) return ''
  if (fileUrl.startsWith('http://') || fileUrl.startsWith('https://')) return fileUrl
  return `${API_ORIGIN}${fileUrl}`
}

export async function listPosts(status = '') {
  try {
    const params = status ? { status } : {}
    const { data } = await api.get('/posts', { params })
    return data.posts || []
  } catch (error) {
    throw new Error(getErrorMessage(error))
  }
}

export async function getPost(id) {
  try {
    const { data } = await api.get(`/posts/${id}`)
    return data.post
  } catch (error) {
    throw new Error(getErrorMessage(error))
  }
}

export async function createPost({ title, content, platforms }) {
  try {
    const { data } = await api.post('/posts', { title, content, platforms })
    return data // { message, id }
  } catch (error) {
    throw new Error(getErrorMessage(error))
  }
}

export async function updatePost(id, { title, content, platforms }) {
  try {
    const { data } = await api.put(`/posts/${id}`, { title, content, platforms })
    return data
  } catch (error) {
    throw new Error(getErrorMessage(error))
  }
}

export async function deletePost(id) {
  try {
    const { data } = await api.delete(`/posts/${id}`)
    return data
  } catch (error) {
    throw new Error(getErrorMessage(error))
  }
}

export async function submitPost(id) {
  try {
    const { data } = await api.post(`/posts/${id}/submit`)
    return data
  } catch (error) {
    throw new Error(getErrorMessage(error))
  }
}

export async function uploadPostImage(postId, file) {
  try {
    const formData = new FormData()
    // postController.js me field name 'image' required hai
    formData.append('image', file)
    const { data } = await api.post(`/posts/${postId}/media`, formData)
    return data.media
  } catch (error) {
    throw new Error(getErrorMessage(error))
  }
}

export async function deletePostImage(postId, mediaId) {
  try {
    const { data } = await api.delete(`/posts/${postId}/media/${mediaId}`)
    return data
  } catch (error) {
    throw new Error(getErrorMessage(error))
  }
}

export async function approvePost(id, { scheduledAt, comment }) {
  try {
    const { data } = await api.post(`/posts/${id}/approve`, {
      scheduledAt,
      comment: comment || undefined,
    })
    return data
  } catch (error) {
    throw new Error(getErrorMessage(error))
  }
}

export async function rejectPost(id, reason) {
  try {
    const { data } = await api.post(`/posts/${id}/reject`, { reason })
    return data
  } catch (error) {
    throw new Error(getErrorMessage(error))
  }
}