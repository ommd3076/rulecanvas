import rateLimit from 'express-rate-limit';

/**
 * [Exp 3] express-rate-limit policies protecting authentication and live decision endpoints.
 * Emits standard Draft-7 RateLimit headers so clients and the Governance console can inspect
 * active quota windows in real time.
 */
export const authRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  limit: 60,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  message: {
    ok: false,
    error: {
      code: 'RATE_LIMIT_AUTH',
      message: 'Too many authentication attempts. Please wait before retrying.',
    },
  },
});

export const evaluateRateLimiter = rateLimit({
  windowMs: 60 * 1000, // 1 minute
  limit: 60,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  message: {
    ok: false,
    error: {
      code: 'RATE_LIMIT_EVALUATE',
      message: 'Decision API rate limit exceeded (60 req/min). Slow down requests.',
    },
  },
});

export const RATE_LIMIT_POLICY_METADATA = {
  auth: { windowMs: 15 * 60 * 1000, limit: 60, scope: '/api/v1/auth/*' },
  evaluate: { windowMs: 60 * 1000, limit: 60, scope: '/api/v1/evaluate/:slug' },
};
