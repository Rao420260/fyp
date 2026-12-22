import { useEffect, useState } from 'react'
import toast from 'react-hot-toast'
import { ShieldCheck, Clock, Loader2 } from 'lucide-react'
import { getMyRoleRequest, requestManagerRole } from '../services/roleRequestsService'

// Sidebar ka chhota card: Creator yahan se Manager banne ki darkhwast bhejta hai
export default function RoleRequestCard() {
  const [request, setRequest] = useState(undefined) // undefined = load ho raha hai
  const [sending, setSending] = useState(false)

  useEffect(() => {
    let active = true
    getMyRoleRequest()
      .then((r) => active && setRequest(r))
      .catch(() => active && setRequest(null))
    return () => {
      active = false
    }
  }, [])

  const handleRequest = async () => {
    if (!window.confirm('Send a request to the admin to make you a Manager?')) return
    setSending(true)
    try {
      await requestManagerRole()
      toast.success('Request sent to the admin')
      setRequest({ status: 'pending' })
    } catch (err) {
      toast.error(err.message)
    } finally {
      setSending(false)
    }
  }

  if (request === undefined) return null

  if (request?.status === 'pending') {
    return (
      <div className="mx-3 mb-3 flex items-start gap-2 rounded-lg bg-amber-50 p-3 text-xs text-amber-800">
        <Clock size={16} className="mt-0.5 shrink-0" />
        <span>Manager role request is waiting for admin approval.</span>
      </div>
    )
  }

  return (
    <div className="mx-3 mb-3 rounded-lg border border-gray-200 p-3">
      <p className="text-xs text-gray-600">
        {request?.status === 'rejected'
          ? 'Your last Manager request was not approved.'
          : 'Want to review and approve posts?'}
      </p>
      <button
        type="button"
        disabled={sending}
        onClick={handleRequest}
        className="mt-2 inline-flex w-full items-center justify-center gap-1.5 rounded-lg bg-primary-50 px-3 py-1.5 text-xs font-semibold text-primary-700 transition hover:bg-primary-100 disabled:opacity-50"
      >
        {sending ? <Loader2 size={14} className="animate-spin" /> : <ShieldCheck size={14} />}
        {request?.status === 'rejected' ? 'Request again' : 'Request Manager role'}
      </button>
    </div>
  )
}
