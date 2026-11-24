import { useCallback, useEffect, useState } from 'react'
import toast from 'react-hot-toast'
import { Loader2, ShieldCheck } from 'lucide-react'
import api, { getErrorMessage } from '../services/api'
import { useAuth } from '../context/AuthContext'

const ROLES = ['creator', 'manager', 'admin']

export default function Users() {
  const { user: currentUser } = useAuth()
  const [users, setUsers] = useState([])
  const [loading, setLoading] = useState(true)
  const [busyId, setBusyId] = useState(null)

  const loadUsers = useCallback(async () => {
    setLoading(true)
    try {
      const { data } = await api.get('/users')
      setUsers(data.users || [])
    } catch (err) {
      toast.error(getErrorMessage(err))
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    loadUsers()
  }, [loadUsers])

  const handleUpdate = async (userId, payload) => {
    setBusyId(userId)
    try {
      await api.patch(`/users/${userId}`, payload)
      setUsers((prev) =>
        prev.map((u) => (u.id === userId ? { ...u, ...payload } : u))
      )
      toast.success('User updated')
    } catch (err) {
      toast.error(getErrorMessage(err))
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
        <h1 className="text-2xl font-bold text-gray-900">Team & Users</h1>
        <p className="text-sm text-gray-500">
          Manage user roles and account status across PostFlow.
        </p>
      </div>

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
                      onClick={() =>
                        handleUpdate(u.id, { is_active: u.is_active ? 0 : 1 })
                      }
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
    </div>
  )
}