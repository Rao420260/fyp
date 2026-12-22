import { ChevronLeft, ChevronRight } from 'lucide-react'

// Neeche ka "Previous 1 2 3 Next". Ek hi page ho to kuch nahi dikhata.
export default function Pagination({ page, totalPages, total, onChange, disabled = false }) {
  if (!totalPages || totalPages <= 1) return null

  // Zyada pages hon to: 1 … 4 5 6 … 12
  const pages = []
  for (let p = 1; p <= totalPages; p++) {
    if (p === 1 || p === totalPages || Math.abs(p - page) <= 1) pages.push(p)
    else if (pages[pages.length - 1] !== '…') pages.push('…')
  }

  const button =
    'inline-flex h-8 min-w-8 items-center justify-center rounded-lg border px-2 text-xs font-semibold transition disabled:cursor-not-allowed disabled:opacity-40'

  return (
    <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
      <p className="text-xs text-gray-500">
        Page {page} of {totalPages}
        {typeof total === 'number' && ` · ${total} total`}
      </p>
      <div className="flex items-center gap-1">
        <button
          type="button"
          disabled={disabled || page <= 1}
          onClick={() => onChange(page - 1)}
          className={`${button} border-gray-200 bg-white text-gray-600 hover:bg-gray-50`}
          aria-label="Previous page"
        >
          <ChevronLeft size={14} />
        </button>
        {pages.map((p, i) =>
          p === '…' ? (
            <span key={`gap-${i}`} className="px-1 text-xs text-gray-400">
              …
            </span>
          ) : (
            <button
              key={p}
              type="button"
              disabled={disabled}
              onClick={() => onChange(p)}
              className={`${button} ${
                p === page
                  ? 'border-primary-600 bg-primary-600 text-white'
                  : 'border-gray-200 bg-white text-gray-600 hover:bg-gray-50'
              }`}
            >
              {p}
            </button>
          )
        )}
        <button
          type="button"
          disabled={disabled || page >= totalPages}
          onClick={() => onChange(page + 1)}
          className={`${button} border-gray-200 bg-white text-gray-600 hover:bg-gray-50`}
          aria-label="Next page"
        >
          <ChevronRight size={14} />
        </button>
      </div>
    </div>
  )
}
