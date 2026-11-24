import { useEffect, useState } from 'react'
import { useNavigate, useParams, Link } from 'react-router-dom'
import toast from 'react-hot-toast'
import { ArrowLeft, Upload, Save, Send, Trash2, Loader2 } from 'lucide-react'
import { useMediaPreviews } from '../hooks/useMediaPreviews'
import {
  createPost,
  getPost,
  updatePost,
  submitPost,
  uploadPostImage,
  deletePostImage,
  resolveMediaUrl,
} from '../services/postsService'

const PLATFORM_OPTIONS = [
  { id: 'facebook', label: 'Facebook' },
  { id: 'instagram', label: 'Instagram' },
  { id: 'linkedin', label: 'LinkedIn' },
]

const MAX_IMAGES = 4

export default function CreatePost() {
  const { id } = useParams()
  const isEdit = Boolean(id)
  const navigate = useNavigate()

  const [title, setTitle] = useState('')
  const [content, setContent] = useState('')
  const [platforms, setPlatforms] = useState(['instagram'])
  const [existingMedia, setExistingMedia] = useState([])
  const [newFiles, setNewFiles] = useState([])
  const [loadingPost, setLoadingPost] = useState(isEdit)
  const [saving, setSaving] = useState(false)

  const newPreviews = useMediaPreviews(newFiles)
  const totalImages = existingMedia.length + newFiles.length

  useEffect(() => {
    if (!isEdit) return
    let active = true

    async function loadExisting() {
      setLoadingPost(true)
      try {
        const post = await getPost(id)
        if (!active) return
        if (!['draft', 'rejected'].includes(post.status)) {
          toast.error(`A ${post.status} post cannot be edited.`)
          navigate('/posts')
          return
        }
        setTitle(post.title || '')
        setContent(post.content || '')
        setPlatforms((post.platforms || []).map((p) => p.platform))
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
      prev.includes(platformId)
        ? prev.filter((p) => p !== platformId)
        : [...prev, platformId]
    )
  }

  const handleFileSelect = (e) => {
    const selected = Array.from(e.target.files || [])
    e.target.value = ''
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
      await deletePostImage(id, mediaId)
      setExistingMedia((prev) => prev.filter((m) => m.id !== mediaId))
      toast.success('Image removed')
    } catch (err) {
      toast.error(err.message)
    }
  }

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

    setSaving(true)
    try {
      let postId = id
      if (isEdit) {
        await updatePost(postId, {
          title: title.trim(),
          content: content.trim(),
          platforms,
        })
      } else {
        const created = await createPost({
          title: title.trim(),
          content: content.trim(),
          platforms,
        })
        postId = created.id
      }

      // Nayi images ek-ek karke upload karein
      for (const file of newFiles) {
        await uploadPostImage(postId, file)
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
            <label className="text-sm font-medium text-gray-700">Title</label>
            <span className="text-xs text-gray-400">{title.length}/150</span>
          </div>
          <input
            type="text"
            maxLength={150}
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="e.g., Summer Product Launch"
            className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-primary-500 focus:outline-none"
          />
        </div>

        <div>
          <label className="block text-sm font-medium text-gray-700">Target Platforms</label>
          <div className="mt-2 flex flex-wrap gap-2">
            {PLATFORM_OPTIONS.map((p) => {
              const active = platforms.includes(p.id)
              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => togglePlatform(p.id)}
                  className={`rounded-lg border px-3.5 py-2 text-xs font-semibold transition ${
                    active
                      ? 'border-primary-600 bg-primary-50 text-primary-700'
                      : 'border-gray-200 bg-white text-gray-600 hover:bg-gray-50'
                  }`}
                >
                  {p.label}
                </button>
              )
            })}
          </div>
        </div>

        <div>
          <div className="flex items-center justify-between">
            <label className="text-sm font-medium text-gray-700">Post Content</label>
            <span className="text-xs text-gray-400">{content.length}/3000</span>
          </div>
          <textarea
            rows={6}
            maxLength={3000}
            value={content}
            onChange={(e) => setContent(e.target.value)}
            placeholder="Write your post copy here..."
            className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-primary-500 focus:outline-none"
          />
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
                  accept="image/jpeg,image/png,image/webp,image/gif"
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
                  className="group relative overflow-hidden rounded-lg border border-primary-200 bg-gray-50"
                >
                  <img
                    src={item.url}
                    alt={item.file.name}
                    className="h-28 w-full object-cover"
                  />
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
            disabled={saving}
            onClick={() => handleSave(false)}
            className="inline-flex items-center gap-2 rounded-lg border border-gray-300 px-4 py-2 text-sm font-semibold text-gray-700 hover:bg-gray-50 disabled:opacity-50"
          >
            <Save size={16} />
            {saving ? 'Saving...' : 'Save Draft'}
          </button>
          <button
            type="button"
            disabled={saving}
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