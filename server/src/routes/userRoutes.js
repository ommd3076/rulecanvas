import { Router } from 'express';
import { authorizeRoles, requireAuth } from '../middleware/rbac.js';
import { listUsersAndSessions, updateUserRole } from '../controllers/userController.js';

const router = Router();

router.use(requireAuth);
router.use(authorizeRoles('admin'));

router.get('/', listUsersAndSessions);
router.patch('/:id/role', updateUserRole);

export default router;
