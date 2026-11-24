import { Router } from 'express'
import { requireAuth, requireRole } from '../middleware/auth.js'
import * as users from '../controllers/userController.js'

const router = Router()

router.use(requireAuth, requireRole('admin'))

router.get('/', users.listUsers)
router.patch('/:id', users.updateUser)

export default router