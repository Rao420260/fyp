import { useCallback, useEffect, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import toast from 'react-hot-toast'
import { Loader2, ShieldCheck, Check, X } from 'lucide-react'
import api, { getErrorMessage } from '../services/api'
import { useAuth } from '../context/AuthContext'
import Pagination from '../components/Pagination'
import {
  listRoleRequests,
  approveRoleRequest,
  rejectRoleRequest,
} from '../services/roleRequestsService'
import { formatDateTime } from '../utils/dates'

const ROLES = ['creator', 'manager', 'admin']

export default function Users() {
  // ?tab=requests se seedha Role Requests khulta hai (notification se aane par)
  const [searchParams, setSearchParams] = useSearchParams()
  const tab = searchParams.get('tab') === 'requests' ? 'requests' : 'team'
  const [requestCount, setRequestCount] = useState(0)

  const openTab = (next) => setSearchParams(next === 'requests' ? { tab: 'requests' } : {})

  // Tab ke upar ginti dikhane ke liye
  const loadRequestCount = useCallback(async () => {
    try {
      const data = await listRoleRequests(1)
      setRequestCount(data.total)
    } catch {
      // ginti na mile to koi baat nahi
    }
  }, [])

  useEffect(() => {
    loadRequestCount()
  }, [loadRequestCount])

  const tabClass = (active) =>
    `rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
      active ? 'bg-primary-600 text-white' : 'border border-gray-200 bg-white text-gray-600 hover:bg-gray-50'
    }`

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-bold text-gray-900">Team & Users</h1>
        <p className="text-sm text-gray-500">
          Manage user roles and account status, and review Manager role requests.
        </p>
      </div>

      <div className="flex gap-2">
        <button type="button" onClick={() => openTab('team')} className={tabClass(tab === 'team')}>
          Team
        </button>
        <button
          type="button"
          onClick={() => openTab('requests')}
          className={tabClass(tab === 'requests')}
        >
          Role Requests
          {requestCount > 0 && (
            <span className="ml-1.5 rounded-full bg-amber-400 px-1.5 py-0.5 text-[10px] font-bold text-white">
              {requestCount}
            </span>
          )}
        </button>
      </div>

      {tab === 'team' ? <TeamTab /> : <RequestsTab onChanged={loadRequestCount} />}
    </div>
  )
}

// ---------- Team: roles aur active/inactive ----------

function TeamTab() {
  const { user: currentUser } = useAuth()
  const [users, setUsers] = useState([])
  const [page, setPage] = useState(1)
  const [paging, setPaging] = useState({ totalPages: 1, total: 0 })
  const [loading, setLoading] = useState(true)
  const [busyId, setBusyId] = useState(null)

  const loadUsers = useCallback(async () => {
    setLoading(true)
    try {
      const { data } = await api.get('/users', { params: { page } })
      setUsers(data.users || [])
      setPaging({ totalPages: data.totalPages, total: data.total })
    } catch (err) {
      toast.error(getErrorMessage(err))
    } finally {
      setLoading(false)
    }
  }, [page])

  useEffect(() => {
    loadUsers()
  }, [loadUsers])

  const handleUpdate = async (userId, payload) => {
    setBusyId(userId)
    try {
      await api.patch(`/users/${userId}`, payload)
      setUsers((prev) => prev.map((u) => (u.id === userId ? { ...u, ...payload } : u)))
      toast.success('User updated')
    } catch (err) {
      toast.error(getErrorMessage(err))
    } finally {
      setBusyId(null)
    }
  }

  if (loading) return <Spinner />

  return (
    <div className="space-y-3">
      <div className="overflow-x-auto rounded-xl border border-gray-200 bg-white">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-gray-200 bg-gray-50 text-xs font-semibold uppercase text-gray-500">
            <tr>
              <th className="px-4 py-3">Name</th>
              <th className="px-4 py-3">Email</th>
              <th className="px-4 py-3">Role</th>
              <th className="px-4 py-3">Status</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-100">
            {users.map((u) => {
              const isSelf = currentUser?.id === u.id
              return (
                <tr key={u.id}>
                  <td className="px-4 py-3 font-medium text-gray-900">
                    <div className="flex items-center gap-1.5">
                      {u.name}
                      {isSelf && (
                        <span className="inline-flex items-center gap-1 rounded bg-primary-50 px-1.5 py-0.5 text-[11px] font-semibold text-primary-700">
                          <ShieldCheck size={12} /> You
                        </span>
                      )}
                    </div>
                  </td>
                  <td className="px-4 py-3 text-gray-600">{u.email}</td>
                  <td className="px-4 py-3">
                    <select
                      disabled={isSelf || busyId === u.id}
                      value={u.role}
                      onChange={(e) => handleUpdate(u.id, { role: e.target.value })}
                      className="rounded-lg border border-gray-300 bg-white px-2.5 py-1 text-xs font-medium capitalize disabled:opacity-60"
                    >
                      {ROLES.map((r) => (
                        <option key={r} value={r}>
                          {r}
                        </option>
                      ))}
                    </select>
                  </td>
                  <td className="px-4 py-3">
                    <button
                      type="button"
                      disabled={isSelf || busyId === u.id}
                      onClick={() => handleUpdate(u.id, { is_active: u.is_active ? 0 : 1 })}
                      className={`rounded-full px-3 py-1 text-xs font-semibold transition disabled:opacity-60 ${
                        u.is_active
                          ? 'bg-emerald-100 text-emerald-700 hover:bg-emerald-200'
                          : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
                      }`}
                    >
                      {u.is_active ? 'Active' : 'Inactive'}
                    </button>
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
      <Pagination page={page} totalPages={paging.totalPages} total={paging.total} onChange={setPage} />
    </div>
  )
}

// ---------- Role Requests: Manager banne ki darkhwastein ----------

function RequestsTab({ onChanged }) {
  const [requests, setRequests] = useState([])
  const [page, setPage] = useState(1)
  const [paging, setPaging] = useState({ totalPages: 1, total: 0 })
  const [loading, setLoading] = useState(true)
  const [busyId, setBusyId] = useState(null)
  const [reasons, setReasons] = useState({})

  const loadRequests = useCallback(async () => {
    setLoading(true)
    try {
      const data = await listRoleRequests(page)
      // Aakhri page khali ho jaye (sab handle ho gaye) to pichla page
      if (data.requests.length === 0 && page > 1) {
        setPage(page - 1)
        return
      }
      setRequests(data.requests)
      setPaging({ totalPages: data.totalPages, total: data.total })
    } catch (err) {
      toast.error(err.message)
    } finally {
      setLoading(false)
    }
  }, [page])

  useEffect(() => {
    loadRequests()
  }, [loadRequests])

  const decide = async (request, approve) => {
    if (!approve && request.source === 'signup') {
      const ok = window.confirm(
        `Reject ${request.name}'s manager signup? Their account will be removed and they can sign up again.`
      )
      if (!ok) return
    }
    setBusyId(request.id)
    try {
      const data = approve
        ? await approveRoleRequest(request.id)
        : await rejectRoleRequest(request.id, (reasons[request.id] || '').trim())
      toast.success(data.message)
      await loadRequests()
      onChanged()
    } catch (err) {
      toast.error(err.message)
    } finally {
      setBusyId(null)
    }
  }

  if (loading) return <Spinner />

  if (requests.length === 0) {
    return (
      <div className="rounded-xl border border-gray-200 bg-white p-8 text-center text-sm text-gray-500">
        No role requests waiting right now.
      </div>
    )
  }

  return (
    <div className="space-y-3">
      {requests.map((r) => (
        <div
          key={r.id}
          className="flex flex-col gap-4 rounded-xl border border-gray-200 bg-white p-5 md:flex-row md:items-center md:justify-between"
        >
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <p className="font-semibold text-gray-900">{r.name}</p>
              <span
                className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                  r.source === 'signup' ? 'bg-amber-100 text-amber-800' : 'bg-indigo-100 text-indigo-700'
                }`}
              >
                {r.source === 'signup' ? 'New manager signup' : 'Creator wants Manager role'}
              </span>
            </div>
            <p className="text-xs text-gray-500">
              {r.email} · requested {formatDateTime(r.created_at)}
            </p>
            {r.note && <p className="text-xs italic text-gray-600">"{r.note}"</p>}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {r.source === 'upgrade' && (
              <input
                type="text"
                maxLength={200}
                value={reasons[r.id] || ''}
                onChange={(e) => setReasons((prev) => ({ ...prev, [r.id]: e.target.value }))}
                placeholder="Reason if rejecting (optional)"
                className="w-56 rounded-lg border border-gray-300 px-3 py-1.5 text-xs"
              />
            )}
            <button
              type="button"
              disabled={busyId === r.id}
              onClick={() => decide(r, true)}
              className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
            >
              <Check size={14} />
              Approve
            </button>
            <button
              type="button"
              disabled={busyId === r.id}
              onClick={() => decide(r, false)}
              className="inline-flex items-center gap-1 rounded-lg border border-red-200 px-3 py-1.5 text-xs font-semibold text-red-600 hover:bg-red-50 disabled:opacity-50"
            >
              <X size={14} />
              Reject
            </button>
          </div>
        </div>
      ))}
      <Pagination page={page} totalPages={paging.totalPages} total={paging.total} onChange={setPage} />
    </div>
  )
}

function Spinner() {
  return (
    <div className="flex h-48 items-center justify-center text-primary-600">
      <Loader2 size={28} className="animate-spin" />
    </div>
  )
}
