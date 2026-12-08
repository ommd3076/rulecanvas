import { Router } from 'express';
import { authorizeRoles, requireAuth } from '../middleware/rbac.js';
import { reviewDecisionValidator } from '../middleware/validators.js';
import { queryAuditLedger } from '../controllers/evaluationController.js';
import { adjudicateEscalation, listEscalationQueue } from '../controllers/reviewController.js';

const router = Router();

router.use(requireAuth);

router.get('/audit', queryAuditLedger);
router.get('/reviews', listEscalationQueue);
router.patch('/reviews/:id', authorizeRoles('admin', 'reviewer'), reviewDecisionValidator, adjudicateEscalation);

export default router;
