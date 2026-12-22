import { useEffect, useState } from 'react'
import { useNavigate, useParams, Link } from 'react-router-dom'
import toast from 'react-hot-toast'
import {
  ArrowLeft,
  Upload,
  Save,
  Send,
  Trash2,
  Loader2,
  Sparkles,
  Undo2,
  CalendarClock,
  AlertTriangle,
} from 'lucide-react'
import { useMediaPreviews } from '../hooks/useMediaPreviews'
import api from '../services/api'
import {
  createPost,
  getPost,
  updatePost,
  submitPost,
  uploadPostImage,
  deletePostImage,
  resolveMediaUrl,
  improveWithAI,
} from '../services/postsService'
import { toLocalInput, localInputToIso, localInputFromNow, isPast } from '../utils/dates'

const PLATFORM_OPTIONS = [
  { id: 'facebook', label: 'Facebook' },
  { id: 'instagram', label: 'Instagram' },
  { id: 'linkedin', label: 'LinkedIn' },
]

const MAX_IMAGES = 4
const MAX_IMAGE_BYTES = 5 * 1024 * 1024 // backend ki limit: 5 MB
const ALLOWED_TYPES = ['image/jpeg', 'image/png', 'image/webp'] // backend sirf yehi leta hai
// Submit ke waqt publish time kam se kam itne minute aage (backend ki shart bhi yehi)
const SUBMIT_MIN_MINUTES = 5

// Jaldi waqt chunne ke button: kal subah 10 baje
function tomorrowAt(hour) {
  const d = new Date()
  d.setDate(d.getDate() + 1)
  d.setHours(hour, 0, 0, 0)
  return toLocalInput(d)
}

export default function CreatePost() {
  const { id } = useParams()
  const isEdit = Boolean(id)
  const navigate = useNavigate()

  const [title, setTitle] = useState('')
  const [content, setContent] = useState('')
  const [platforms, setPlatforms] = useState([])
  // Publish waqt, <input type="datetime-local"> ke format me (user ka apna waqt)
  const [scheduleInput, setScheduleInput] = useState('')
  // Kaun se platform connected hain (null = abhi pata nahi / load nahi hua)
  const [connectedPlatforms, setConnectedPlatforms] = useState(null)
  const [existingMedia, setExistingMedia] = useState([])
  const [newFiles, setNewFiles] = useState([])
  const [loadingPost, setLoadingPost] = useState(isEdit)
  const [saving, setSaving] = useState(false)
  // Nayi post pehli dafa save ho jaye to uska id yahan, taake dobara "Save" par duplicate na bane
  const [savedPostId, setSavedPostId] = useState(null)
  // AI
  const [aiBusy, setAiBusy] = useState(false)
  const [beforeAi, setBeforeAi] = useState(null) // Undo ke liye purana text

  const newPreviews = useMediaPreviews(newFiles)
  const totalImages = existingMedia.length + newFiles.length
  const scheduleIso = localInputToIso(scheduleInput)
  const scheduleTooSoon = Boolean(scheduleIso) && isPast(scheduleIso, SUBMIT_MIN_MINUTES)

  // Connected accounts load karo taake jo connected nahi woh platform select hi na ho sake
  useEffect(() => {
    let active = true
    api
      .get('/accounts')
      .then(({ data }) => {
        if (!active) return
        const list = (data.accounts || [])
          .filter((a) => a.status === 'connected')
          .map((a) => a.platform)
        setConnectedPlatforms(list)
      })
      .catch(() => {
        // Load na ho to kuch band nahi karte; server save ke waqt khud bata dega
      })
    return () => {
      active = false
    }
  }, [])

  useEffect(() => {
    if (!isEdit) return
    let active = true

    async function loadExisting() {
      setLoadingPost(true)
      try {
        const post = await getPost(id)
        if (!active) return
        if (!['draft', 'rejected', 'failed'].includes(post.status)) {
          toast.error(`A ${post.status} post cannot be edited.`)
          navigate('/posts')
          return
        }
        setTitle(post.title || '')
        setContent(post.content || '')
        setPlatforms((post.platforms || []).map((p) => p.platform))
        setScheduleInput(toLocalInput(post.scheduled_for))
        setExistingMedia(post.media || [])
      } catch (err) {
        if (active) {
          toast.error(err.message)
          navigate('/posts')
        }
      } finally {
        if (active) setLoadingPost(false)
      }
    }

    loadExisting()
    return () => {
      active = false
    }
  }, [id, isEdit, navigate])

  const togglePlatform = (platformId) => {
    setPlatforms((prev) =>
      prev.includes(platformId) ? prev.filter((p) => p !== platformId) : [...prev, platformId]
    )
  }

  const handleFileSelect = (e) => {
    const picked = Array.from(e.target.files || [])
    e.target.value = ''
    if (picked.length === 0) return

    // Galat qisam ya bohat bari tasveer pehle hi rok do (server par bhejne se pehle)
    const selected = picked.filter((file) => {
      if (!ALLOWED_TYPES.includes(file.type)) {
        toast.error(`${file.name}: only JPG, PNG or WebP images are allowed`)
        return false
      }
      if (file.size > MAX_IMAGE_BYTES) {
        toast.error(`${file.name}: image must be 5 MB or smaller`)
        return false
      }
      return true
    })
    if (selected.length === 0) return

    const remainingSlots = MAX_IMAGES - totalImages
    if (remainingSlots <= 0) {
      toast.error(`Maximum ${MAX_IMAGES} images allowed per post.`)
      return
    }
    if (selected.length > remainingSlots) {
      toast.error(`Only ${remainingSlots} more image(s) can be added.`)
    }
    setNewFiles((prev) => [...prev, ...selected.slice(0, remainingSlots)])
  }

  const handleRemoveNewFile = (indexToRemove) => {
    setNewFiles((prev) => prev.filter((_, idx) => idx !== indexToRemove))
  }

  const handleDeleteExistingMedia = async (mediaId) => {
    try {
      await deletePostImage(id || savedPostId, mediaId)
      setExistingMedia((prev) => prev.filter((m) => m.id !== mediaId))
      toast.success('Image removed')
    } catch (err) {
      toast.error(err.message)
    }
  }

  // ---------- AI ----------
  const hasTitle = title.trim().length > 0
  const hasContent = content.trim().length > 0
  const aiLabel = hasTitle && !hasContent ? 'Write post with AI' : 'Improve with AI'

  const handleAi = async () => {
    if (!hasTitle && !hasContent) {
      toast.error('Write a title first')
      return
    }
    setAiBusy(true)
    try {
      const result = await improveWithAI({
        title: title.trim(),
        content: content.trim(),
        platforms,
      })
      setBeforeAi({ title, content })
      setTitle(result.title)
      setContent(result.content)
      toast.success(hasContent ? 'AI improved your post' : 'AI wrote your post')
    } catch (err) {
      toast.error(err.message)
    } finally {
      setAiBusy(false)
    }
  }

  const handleUndoAi = () => {
    if (!beforeAi) return
    setTitle(beforeAi.title)
    setContent(beforeAi.content)
    setBeforeAi(null)
  }

  // ---------- Save / Submit ----------
  const handleSave = async (shouldSubmit) => {
    if (!title.trim()) {
      toast.error('Title is required')
      return
    }
    if (!content.trim()) {
      toast.error('Post text is required')
      return
    }
    if (shouldSubmit && platforms.length === 0) {
      toast.error('Choose at least one platform before submitting')
      return
    }
    if (shouldSubmit && !scheduleIso) {
      toast.error('Pick a publish date and time before submitting')
      return
    }
    if (shouldSubmit && scheduleTooSoon) {
      toast.error(`Publish time must be at least ${SUBMIT_MIN_MINUTES} minutes from now`)
      return
    }

    setSaving(true)
    try {
      // Post pehle ban chuki ho (edit, ya pichli koshish me save ho gayi) to dobara nahi banate
      let postId = id || savedPostId
      const details = {
        title: title.trim(),
        content: content.trim(),
        platforms,
        scheduledFor: scheduleIso,
      }
      if (postId) {
        await updatePost(postId, details)
      } else {
        const created = await createPost(details)
        postId = created.id
        setSavedPostId(created.id)
      }

      // Nayi images ek-ek karke upload karein. Jo upload ho jaye usay list se hata do,
      // taake error ke baad dobara save karne par wohi image do baar na jaye
      for (const file of newFiles) {
        const media = await uploadPostImage(postId, file)
        setNewFiles((prev) => prev.filter((f) => f !== file))
        if (media) setExistingMedia((prev) => [...prev, media])
      }

      if (shouldSubmit) {
        await submitPost(postId)
        toast.success('Post submitted for manager approval!')
      } else {
        toast.success(isEdit ? 'Post updated as draft' : 'Draft saved')
      }

      navigate('/posts')
    } catch (err) {
      toast.error(err.message)
    } finally {
      setSaving(false)
    }
  }

  if (loadingPost) {
    return (
      <div className="flex h-56 items-center justify-center text-primary-600">
        <Loader2 size={28} className="animate-spin" />
      </div>
    )
  }

  const busy = saving || aiBusy

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <Link
            to="/posts"
            className="inline-flex items-center gap-1.5 text-xs font-medium text-gray-500 hover:text-gray-800"
          >
            <ArrowLeft size={14} />
            Back to Posts
          </Link>
          <h1 className="mt-1 text-2xl font-bold text-gray-900">
            {isEdit ? 'Edit Post' : 'Create New Post'}
          </h1>
        </div>
      </div>

      <div className="space-y-5 rounded-xl border border-gray-200 bg-white p-6">
        <div>
          <div className="flex items-center justify-between">
            <label htmlFor="post-title" className="text-sm font-medium text-gray-700">
              Title
            </label>
            <span className="text-xs text-gray-400">{title.length}/150</span>
          </div>
          <input
            id="post-title"
            type="text"
            maxLength={150}
            value={title}
            disabled={aiBusy}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="e.g., Summer Product Launch"
            className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-primary-500 focus:outline-none disabled:bg-gray-50"
          />
        </div>

        <div>
          <label className="block text-sm font-medium text-gray-700">Target Platforms</label>
          <div className="mt-2 flex flex-wrap gap-2">
            {PLATFORM_OPTIONS.map((p) => {
              const active = platforms.includes(p.id)
              const notConnected = connectedPlatforms !== null && !connectedPlatforms.includes(p.id)
              return (
                <button
                  key={p.id}
                  type="button"
                  // Pehle se select ho to hatane do, warna not-connected platform select na ho
                  disabled={notConnected && !active}
                  onClick={() => togglePlatform(p.id)}
                  title={notConnected ? 'This account is not connected yet' : undefined}
                  className={`rounded-lg border px-3.5 py-2 text-xs font-semibold transition disabled:cursor-not-allowed disabled:opacity-50 ${
                    active
                      ? 'border-primary-600 bg-primary-50 text-primary-700'
                      : 'border-gray-200 bg-white text-gray-600 hover:bg-gray-50'
                  }`}
                >
                  {p.label}
                  {notConnected && ' (not connected)'}
                </button>
              )
            })}
          </div>
        </div>

        <div>
          <div className="flex items-center justify-between">
            <label htmlFor="post-content" className="text-sm font-medium text-gray-700">
              Post Content
            </label>
            <span className="text-xs text-gray-400">{content.length}/3000</span>
          </div>
          <textarea
            id="post-content"
            rows={7}
            maxLength={3000}
            value={content}
            disabled={aiBusy}
            onChange={(e) => setContent(e.target.value)}
            placeholder="Write your post here, or just write a title and let AI write it for you..."
            className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-primary-500 focus:outline-none disabled:bg-gray-50"
          />

          {/* AI: title/text behtar karo, ya sirf title se poori post likho */}
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={busy || (!hasTitle && !hasContent)}
              onClick={handleAi}
              title={!hasTitle && !hasContent ? 'Write a title first' : undefined}
              className="inline-flex items-center gap-1.5 rounded-lg bg-linear-to-r from-primary-600 to-violet-600 px-3.5 py-2 text-xs font-semibold text-white shadow-sm transition hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {aiBusy ? <Loader2 size={14} className="animate-spin" /> : <Sparkles size={14} />}
              {aiBusy ? 'AI is writing...' : aiLabel}
            </button>
            {beforeAi && !aiBusy && (
              <button
                type="button"
                onClick={handleUndoAi}
                className="inline-flex items-center gap-1.5 rounded-lg border border-gray-300 px-3 py-2 text-xs font-semibold text-gray-700 hover:bg-gray-50"
              >
                <Undo2 size={14} />
                Undo AI
              </button>
            )}
            <span className="text-xs text-gray-400">
              {!hasTitle && !hasContent
                ? 'Write a title first'
                : 'AI rewrites the title and text in these boxes'}
            </span>
          </div>
        </div>

        {/* Publish waqt: isi page par chuna jata hai */}
        <div>
          <label htmlFor="post-schedule" className="flex items-center gap-1.5 text-sm font-medium text-gray-700">
            <CalendarClock size={16} className="text-primary-600" />
            Publish date & time
          </label>
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <input
              id="post-schedule"
              type="datetime-local"
              value={scheduleInput}
              min={localInputFromNow(SUBMIT_MIN_MINUTES)}
              onChange={(e) => setScheduleInput(e.target.value)}
              className="rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-primary-500 focus:outline-none"
            />
            <button
              type="button"
              onClick={() => setScheduleInput(localInputFromNow(60))}
              className="rounded-lg border border-gray-200 px-3 py-2 text-xs font-medium text-gray-600 hover:bg-gray-50"
            >
              In 1 hour
            </button>
            <button
              type="button"
              onClick={() => setScheduleInput(tomorrowAt(10))}
              className="rounded-lg border border-gray-200 px-3 py-2 text-xs font-medium text-gray-600 hover:bg-gray-50"
            >
              Tomorrow 10 AM
            </button>
            {scheduleInput && (
              <button
                type="button"
                onClick={() => setScheduleInput('')}
                className="rounded-lg px-2 py-2 text-xs font-medium text-gray-400 hover:text-gray-700"
              >
                Clear
              </button>
            )}
          </div>
          {scheduleTooSoon ? (
            <p className="mt-1.5 flex items-center gap-1 text-xs text-amber-700">
              <AlertTriangle size={13} />
              This time is too soon or has passed. Pick a time at least {SUBMIT_MIN_MINUTES} minutes
              from now before submitting.
            </p>
          ) : (
            <p className="mt-1.5 text-xs text-gray-400">
              Your local time. Needed to submit for approval; optional for a draft. The manager
              approves it for this time.
            </p>
          )}
        </div>

        <div>
          <div className="flex items-center justify-between">
            <label className="text-sm font-medium text-gray-700">
              Images ({totalImages}/{MAX_IMAGES})
            </label>
            {totalImages < MAX_IMAGES && (
              <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-gray-300 px-3 py-1.5 text-xs font-semibold text-gray-700 hover:bg-gray-50">
                <Upload size={14} />
                Add Images
                <input
                  type="file"
                  accept={ALLOWED_TYPES.join(',')}
                  multiple
                  onChange={handleFileSelect}
                  className="hidden"
                />
              </label>
            )}
          </div>

          {(existingMedia.length > 0 || newPreviews.length > 0) && (
            <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4">
              {existingMedia.map((m) => (
                <div
                  key={`existing-${m.id}`}
                  className="group relative overflow-hidden rounded-lg border border-gray-200 bg-gray-50"
                >
                  <img
                    src={resolveMediaUrl(m.file_url)}
                    alt="Uploaded attachment"
                    className="h-28 w-full object-cover"
                  />
                  <button
                    type="button"
                    onClick={() => handleDeleteExistingMedia(m.id)}
                    title="Delete image"
                    className="absolute right-1.5 top-1.5 rounded-md bg-black/70 p-1 text-white hover:bg-red-600"
                  >
                    <Trash2 size={13} />
                  </button>
                </div>
              ))}

              {newPreviews.map((item, idx) => (
                <div
                  key={item.url}
                  className="group relative overflow-hidden rounded-lg border border-primary-100 bg-gray-50"
                >
                  <img src={item.url} alt={item.file.name} className="h-28 w-full object-cover" />
                  <button
                    type="button"
                    onClick={() => handleRemoveNewFile(idx)}
                    title="Remove selected image"
                    className="absolute right-1.5 top-1.5 rounded-md bg-black/70 p-1 text-white hover:bg-red-600"
                  >
                    <Trash2 size={13} />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="flex flex-wrap justify-end gap-3 border-t border-gray-100 pt-4">
          <button
            type="button"
            disabled={busy}
            onClick={() => handleSave(false)}
            className="inline-flex items-center gap-2 rounded-lg border border-gray-300 px-4 py-2 text-sm font-semibold text-gray-700 hover:bg-gray-50 disabled:opacity-50"
          >
            <Save size={16} />
            {saving ? 'Saving...' : 'Save Draft'}
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => handleSave(true)}
            className="inline-flex items-center gap-2 rounded-lg bg-primary-600 px-4 py-2 text-sm font-semibold text-white hover:bg-primary-700 disabled:opacity-50"
          >
            <Send size={16} />
            {saving ? 'Submitting...' : 'Submit for Approval'}
          </button>
        </div>
      </div>
    </div>
  )
}
