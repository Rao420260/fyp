import { Router } from 'express'
import { requireAuth, requireRole } from '../middleware/auth.js'
import * as roleRequests from '../controllers/roleRequestController.js'

const router = Router()

router.use(requireAuth)

// Creator ke liye
router.post('/', requireRole('creator'), roleRequests.createRequest)
router.get('/mine', roleRequests.myLatestRequest)

// Admin ke liye
router.get('/', requireRole('admin'), roleRequests.listRequests)
router.post('/:id/approve', requireRole('admin'), roleRequests.approveRequest)
router.post('/:id/reject', requireRole('admin'), roleRequests.rejectRequest)

export default router
