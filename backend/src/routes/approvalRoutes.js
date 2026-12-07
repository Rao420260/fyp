import { Router } from 'express'
import { requireAuth, requireRole } from '../middleware/auth.js'
import * as approvals from '../controllers/approvalController.js'

const router = Router()

// Is file ke har route ke liye login zaroori hai
router.use(requireAuth)

// Manager aur Admin dono approve, reject, reschedule ya cancel kar sakte hain
router.post('/:id/approve', requireRole('manager', 'admin'), approvals.approvePost)
router.post('/:id/reject', requireRole('manager', 'admin'), approvals.rejectPost)
router.patch('/:id/schedule', requireRole('manager', 'admin'), approvals.reschedulePost)
router.post('/:id/cancel', requireRole('manager', 'admin'), approvals.cancelSchedule)

export default router