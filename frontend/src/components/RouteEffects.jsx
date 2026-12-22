import { useEffect } from 'react'
import { useLocation } from 'react-router-dom'

// Har page ka tab title
const titles = {
  '/': 'PostFlow - Social Media Scheduler',
  '/login': 'Login | PostFlow',
  '/signup': 'Sign up | PostFlow',
  '/connect': 'Connect accounts | PostFlow',
  '/assistant': 'AI Assistant | PostFlow',
  '/dashboard': 'Dashboard | PostFlow',
  '/posts': 'Posts | PostFlow',
  '/posts/new': 'Create post | PostFlow',
  '/approvals': 'Approvals | PostFlow',
  '/calendar': 'Calendar | PostFlow',
  '/users': 'Users | PostFlow',
}

function titleFor(pathname) {
  if (titles[pathname]) return titles[pathname]
  // /posts/12/edit jaisa rasta
  if (/^\/posts\/\d+\/edit$/.test(pathname)) return 'Edit post | PostFlow'
  return 'Page not found | PostFlow'
}

export default function RouteEffects() {
  const { pathname, hash } = useLocation()

  // Page badle to tab ka title badal do
  useEffect(() => {
    document.title = titleFor(pathname)
  }, [pathname])

  // Page badle to upar se shuru karo (lekin #features jaise links par nahi)
  useEffect(() => {
    if (hash) return
    window.scrollTo(0, 0)
  }, [pathname, hash])

  return null
}