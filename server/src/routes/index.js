import { Router } from 'express';
import authRoutes from './authRoutes.js';
import policyRoutes from './policyRoutes.js';
import evaluateRoutes from './evaluateRoutes.js';
import auditRoutes from './auditRoutes.js';
import userRoutes from './userRoutes.js';
import { RATE_LIMIT_POLICY_METADATA } from '../middleware/rateLimiter.js';

/**
 * [Exp 4] Hierarchical modular router mounting all /api/v1 sub-routers.
 */
const router = Router();

router.get('/health', (req, res) => {
  res.json({
    ok: true,
    service: 'RuleCanvas by ENNORM',
    version: '1.0.0',
    timestamp: new Date().toISOString(),
    rateLimits: RATE_LIMIT_POLICY_METADATA,
  });
});

router.use('/auth', authRoutes);
router.use('/policies', policyRoutes);
router.use('/evaluate', evaluateRoutes);
router.use('/', auditRoutes);
router.use('/users', userRoutes);

export default router;
