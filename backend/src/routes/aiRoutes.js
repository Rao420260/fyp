import { Router } from 'express'
import { requireAuth, requireRole } from '../middleware/auth.js'
import { improvePost } from '../controllers/aiController.js'

const router = Router()

// Sirf Creator post likhta hai, is liye AI bhi usi ke liye
router.post('/improve', requireAuth, requireRole('creator'), improvePost)

export default router
