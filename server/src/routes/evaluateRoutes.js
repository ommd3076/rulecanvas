import { Router } from 'express';
import { requireJwtAuth } from '../middleware/jwtAuth.js';
import { evaluateRateLimiter } from '../middleware/rateLimiter.js';
import { evaluateValidator } from '../middleware/validators.js';
import { evaluateLivePolicy } from '../controllers/evaluationController.js';

const router = Router();

/**
 * [Exp 12] Stateless JWT-authenticated Decision API endpoint.
 * Protected by rate limiting, JWT Bearer verification, and express-validator.
 */
router.post('/:slug', evaluateRateLimiter, requireJwtAuth, evaluateValidator, evaluateLivePolicy);

export default router;
