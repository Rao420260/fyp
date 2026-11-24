import { Router } from 'express'
import { requireAuth, requireRole } from '../middleware/auth.js'
import * as accounts from '../controllers/accountController.js'

const router = Router()

router.use(requireAuth)

router.get('/', accounts.listAccounts)
router.post('/', requireRole('admin', 'manager', 'creator'), accounts.connectAccount)
router.delete('/:id', requireRole('admin', 'manager', 'creator'), accounts.disconnectAccount)

export default router