import { body, param, validationResult } from 'express-validator';
import { AppError } from './errorHandler.js';

/**
 * [Exp 5] express-validator chains for auth, policy CRUD, live evaluation, and review actions.
 * Rejects malformed payloads at the API boundary before reaching controllers or the engine.
 */
export function validateRequest(req, res, next) {
  const result = validationResult(req);
  if (!result.isEmpty()) {
    return next(
      new AppError(
        result.array()[0]?.msg || 'Request validation failed.',
        400,
        'VALIDATION_ERROR',
        result.array().map((e) => ({ field: e.path, message: e.msg }))
      )
    );
  }
  return next();
}

export const registerValidator = [
  body('name').trim().isLength({ min: 2, max: 80 }).withMessage('Name must be 2-80 characters.'),
  body('email').trim().isEmail().normalizeEmail().withMessage('A valid email address is required.'),
  body('password')
    .isString()
    .isLength({ min: 6, max: 128 })
    .withMessage('Password must be at least 6 characters.'),
  body('department').optional().trim().isLength({ max: 80 }),
  validateRequest,
];

export const loginValidator = [
  body('email').trim().isEmail().normalizeEmail().withMessage('Valid email is required.'),
  body('password').isString().notEmpty().withMessage('Password is required.'),
  validateRequest,
];

export const policySaveValidator = [
  body('name').trim().isLength({ min: 3, max: 120 }).withMessage('Policy name must be 3-120 characters.'),
  body('slug')
    .optional()
    .trim()
    .matches(/^[a-z0-9-]+$/)
    .withMessage('Slug may only contain lowercase letters, numbers, and hyphens.'),
  body('fields').isArray({ min: 1 }).withMessage('Policy must define at least one typed input field.'),
  body('nodes').isArray({ min: 1 }).withMessage('Policy must contain at least one node.'),
  body('edges').isArray().withMessage('Edges must be an array.'),
  validateRequest,
];

export const evaluateValidator = [
  param('slug').trim().matches(/^[a-z0-9-]+$/).withMessage('Invalid policy slug.'),
  body('inputPayload')
    .isObject()
    .withMessage('Request body must contain an "inputPayload" JSON object.'),
  validateRequest,
];

export const reviewDecisionValidator = [
  body('decision')
    .isIn(['APPROVED', 'REJECTED', 'INFO_REQUESTED'])
    .withMessage('Decision must be APPROVED, REJECTED, or INFO_REQUESTED.'),
  body('reviewerNote')
    .trim()
    .isLength({ min: 3, max: 500 })
    .withMessage('Reviewer note (3-500 characters) is required for audit accountability.'),
  validateRequest,
];
