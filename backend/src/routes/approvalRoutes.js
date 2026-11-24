import { Router } from 'express'
import { requireAuth, requireRole } from '../middleware/auth.js'
import * as approvals from '../controllers/approvalController.js'

const router = Router()

// Is file ke har route ke liye login zaroori hai
router.use(requireAuth)

// Sirf Manager approve, reject, reschedule ya cancel kar sakta hai
router.post('/:id/approve', requireRole('manager'), approvals.approvePost)
router.post('/:id/reject', requireRole('manager'), approvals.rejectPost)
router.patch('/:id/schedule', requireRole('manager'), approvals.reschedulePost)
router.post('/:id/cancel', requireRole('manager'), approvals.cancelSchedule)

export default router