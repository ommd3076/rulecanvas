import { Router } from 'express';
import { authorizeRoles, requireAuth } from '../middleware/rbac.js';
import { policySaveValidator } from '../middleware/validators.js';
import {
  compileAndMaybePublish,
  createPolicy,
  deletePolicy,
  getPolicyById,
  listPolicies,
  listPolicyVersions,
  updatePolicy,
} from '../controllers/policyController.js';
import { runShadowDrift, testDraftPolicy } from '../controllers/evaluationController.js';

const router = Router();

router.use(requireAuth);

router.get('/', listPolicies);
router.post('/', authorizeRoles('admin', 'architect'), policySaveValidator, createPolicy);
router.get('/:id', getPolicyById);
router.put('/:id', authorizeRoles('admin', 'architect'), policySaveValidator, updatePolicy);
router.delete('/:id', authorizeRoles('admin'), deletePolicy);

// Nested Policy Compiler, Version History, Draft Test Runner & Shadow-Mode Drift Simulator
router.post('/:id/compile', authorizeRoles('admin', 'architect'), compileAndMaybePublish);
router.get('/:id/versions', listPolicyVersions);
router.post('/:id/test', testDraftPolicy);
router.post('/:id/drift', runShadowDrift);

export default router;
