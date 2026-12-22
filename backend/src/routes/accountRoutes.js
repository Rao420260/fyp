import { Router } from 'express'
import { requireAuth, requireRole } from '../middleware/auth.js'
import * as accounts from '../controllers/accountController.js'

const router = Router()

router.use(requireAuth)

// Sab dekh sakte hain, lekin team ke accounts jorna/hatana sirf Manager aur Admin ka kaam
router.get('/', accounts.listAccounts)
router.post('/', requireRole('admin', 'manager'), accounts.connectAccount)
router.delete('/:id', requireRole('admin', 'manager'), accounts.disconnectAccount)

export default router