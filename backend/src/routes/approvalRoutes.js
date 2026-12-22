import { Router } from 'express'
import { requireAuth, requireRole } from '../middleware/auth.js'
import * as approvals from '../controllers/approvalController.js'

const router = Router()

// Is file ke har route ke liye login zaroori hai
router.use(requireAuth)

// Manager aur Admin: approve, reject, schedule cancel, aur failed post ko retry.
// (Publish ka waqt ab Create Post par chuna jata hai; alag reschedule nahi.)
router.post('/:id/approve', requireRole('manager', 'admin'), approvals.approvePost)
router.post('/:id/reject', requireRole('manager', 'admin'), approvals.rejectPost)
router.post('/:id/cancel', requireRole('manager', 'admin'), approvals.cancelSchedule)
router.post('/:id/retry', requireRole('manager', 'admin'), approvals.retryPost)

export default router
