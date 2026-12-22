import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import toast from 'react-hot-toast'
import { ArrowLeft, CheckCircle2, Link2, Unlink, Loader2 } from 'lucide-react'
import api, { getErrorMessage } from '../services/api'
import { useAuth } from '../context/AuthContext'

const PLATFORMS = [
  {
    id: 'facebook',
    name: 'Facebook Page',
    description: 'Publish updates, announcements, and campaign visuals to your Facebook Page.',
    placeholder: 'e.g., PostFlow Official Page',
  },
  {
    id: 'instagram',
    name: 'Instagram Business',
    description: 'Schedule visual posts and carousel imagery for your Instagram audience.',
    placeholder: 'e.g., @postflow.studio',
  },
  {
    id: 'linkedin',
    name: 'LinkedIn Company',
    description: 'Share professional articles, product launches, and brand updates.',
    placeholder: 'e.g., PostFlow Technologies',
  },
]

export default function ConnectAccounts() {
  const { role } = useAuth()
  // Creator sirf dekh sakta hai; jorna/hatana Manager aur Admin karte hain
  const canManage = role === 'manager' || role === 'admin'
  const [accounts, setAccounts] = useState([])
  const [names, setNames] = useState({})
  const [loading, setLoading] = useState(true)
  const [busyPlatform, setBusyPlatform] = useState(null)

  const loadAccounts = useCallback(async () => {
    setLoading(true)
    try {
      const { data } = await api.get('/accounts')
      setAccounts(data.accounts || [])
    } catch (err) {
      toast.error(getErrorMessage(err))
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    loadAccounts()
  }, [loadAccounts])

  const handleConnect = async (platformId) => {
    const accountName = (names[platformId] || '').trim()
    if (!accountName) {
      toast.error('Please enter an account or page handle first')
      return
    }

    setBusyPlatform(platformId)
    try {
      await api.post('/accounts', {
        platform: platformId,
        account_name: accountName,
      })
      toast.success('Social account connected!')
      setNames((prev) => ({ ...prev, [platformId]: '' }))
      await loadAccounts()
    } catch (err) {
      toast.error(getErrorMessage(err))
    } finally {
      setBusyPlatform(null)
    }
  }

  const handleDisconnect = async (account) => {
    setBusyPlatform(account.platform)
    try {
      await api.delete(`/accounts/${account.id}`)
      toast.success('Account disconnected')
      await loadAccounts()
    } catch (err) {
      toast.error(getErrorMessage(err))
    } finally {
      setBusyPlatform(null)
    }
  }

  return (
    <div className="min-h-screen bg-gray-50 px-4 py-8 sm:px-6">
      <div className="mx-auto max-w-4xl space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <Link
              to="/dashboard"
              className="inline-flex items-center gap-1.5 text-xs font-medium text-gray-500 hover:text-gray-900"
            >
              <ArrowLeft size={14} />
              Back to Dashboard
            </Link>
            <h1 className="mt-1 text-2xl font-bold text-gray-900">Connect Social Accounts</h1>
            <p className="text-sm text-gray-500">
              Connect your social channels so PostFlow can validate and publish scheduled posts.
            </p>
          </div>
        </div>

        {loading ? (
          <div className="flex h-48 items-center justify-center text-primary-600">
            <Loader2 size={28} className="animate-spin" />
          </div>
        ) : (
          <div className="grid gap-4 md:grid-cols-3">
            {PLATFORMS.map((p) => {
              const connected = accounts.find(
                (a) => a.platform === p.id && a.status === 'connected'
              )
              const isBusy = busyPlatform === p.id

              return (
                <div
                  key={p.id}
                  className="flex flex-col justify-between rounded-xl border border-gray-200 bg-white p-5"
                >
                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <h2 className="text-base font-semibold text-gray-900">{p.name}</h2>
                      {connected ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-0.5 text-xs font-semibold text-emerald-700">
                          <CheckCircle2 size={12} /> Connected
                        </span>
                      ) : (
                        <span className="rounded-full bg-gray-100 px-2.5 py-0.5 text-xs font-medium text-gray-500">
                          Not connected
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-gray-600">{p.description}</p>
                  </div>

                  <div className="mt-5 space-y-2.5 border-t border-gray-100 pt-4">
                    {!canManage ? (
                      <p className="text-xs text-gray-500">
                        {connected ? (
                          <>
                            Handle:{' '}
                            <span className="font-medium text-primary-700">
                              {connected.account_name}
                            </span>
                          </>
                        ) : (
                          'Ask a manager to connect this account.'
                        )}
                      </p>
                    ) : connected ? (
                      <>
                        <p className="truncate text-xs font-medium text-gray-800">
                          Handle: <span className="text-primary-700">{connected.account_name}</span>
                        </p>
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => handleDisconnect(connected)}
                          className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg border border-red-200 px-3 py-2 text-xs font-semibold text-red-600 hover:bg-red-50 disabled:opacity-50"
                        >
                          <Unlink size={14} />
                          {isBusy ? 'Disconnecting...' : 'Disconnect'}
                        </button>
                      </>
                    ) : (
                      <>
                        <input
                          type="text"
                          value={names[p.id] || ''}
                          onChange={(e) =>
                            setNames((prev) => ({ ...prev, [p.id]: e.target.value }))
                          }
                          placeholder={p.placeholder}
                          className="w-full rounded-lg border border-gray-300 px-3 py-1.5 text-xs focus:border-primary-500 focus:outline-none"
                        />
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => handleConnect(p.id)}
                          className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg bg-primary-600 px-3 py-2 text-xs font-semibold text-white hover:bg-primary-700 disabled:opacity-50"
                        >
                          <Link2 size={14} />
                          {isBusy ? 'Connecting...' : 'Connect Account'}
                        </button>
                      </>
                    )}
                  </div>
                </div>
              )
            })}
          </div>
        )}
      </div>
    </div>
  )
}