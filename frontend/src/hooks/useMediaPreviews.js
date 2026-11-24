import { useEffect, useState } from 'react'

export function useMediaPreviews(files = []) {
  const [previews, setPreviews] = useState([])

  useEffect(() => {
    if (!Array.isArray(files) || files.length === 0) {
      setPreviews([])
      return undefined
    }

    const next = files.map((file) => ({
      file,
      url: URL.createObjectURL(file),
    }))

    setPreviews(next)

    return () => {
      next.forEach((item) => URL.revokeObjectURL(item.url))
    }
  }, [files])

  return previews
}