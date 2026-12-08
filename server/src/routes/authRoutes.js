import { Router } from 'express';
import { authRateLimiter } from '../middleware/rateLimiter.js';
import { loginValidator, registerValidator } from '../middleware/validators.js';
import { requireAuth } from '../middleware/rbac.js';
import {
  getCurrentUser,
  login,
  logout,
  mintJwtToken,
  register,
} from '../controllers/authController.js';

const router = Router();

router.post('/register', authRateLimiter, registerValidator, register);
router.post('/login', authRateLimiter, loginValidator, login);
router.post('/logout', logout);
router.get('/me', requireAuth, getCurrentUser);
router.post('/token', requireAuth, mintJwtToken);

export default router;
