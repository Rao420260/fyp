import api, { getErrorMessage } from './api'

async function request(promise) {
  try {
    const { data } = await promise
    return data
  } catch (error) {
    throw new Error(getErrorMessage(error))
  }
}

// Creator: Manager banne ki darkhwast
export async function requestManagerRole(note = '') {
  return request(api.post('/role-requests', { note }))
}

// Login user ki sab se nayi darkhwast (ya null)
export async function getMyRoleRequest() {
  const data = await request(api.get('/role-requests/mine'))
  return data.request
}

// Admin
export async function listRoleRequests(page = 1) {
  return request(api.get('/role-requests', { params: { page } }))
}

export async function approveRoleRequest(id) {
  return request(api.post(`/role-requests/${id}/approve`))
}

export async function rejectRoleRequest(id, reason = '') {
  return request(api.post(`/role-requests/${id}/reject`, { reason }))
}
