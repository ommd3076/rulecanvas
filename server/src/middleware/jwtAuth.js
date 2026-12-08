import jwt from 'jsonwebtoken';
import { AppError } from './errorHandler.js';

const JWT_EXPIRES_IN = '12h';

function getJwtSecret() {
  return process.env.JWT_SECRET || 'ennorm-rulecanvas-jwt-secret-dev';
}

/**
 * [Exp 12] Stateless JWT sign helper & verification middleware for external
 * machine-to-machine decision requests at POST /api/v1/evaluate/:slug.
 */
export function signApiToken(user, scope = 'evaluate:all') {
  return jwt.sign(
    {
      sub: user._id ? user._id.toString() : user.id,
      email: user.email,
      role: user.role,
      scope,
    },
    getJwtSecret(),
    { expiresIn: JWT_EXPIRES_IN, issuer: 'rulecanvas-ennorm' }
  );
}

export function requireJwtAuth(req, res, next) {
  const authHeader = req.headers.authorization || '';
  if (!authHeader.startsWith('Bearer ')) {
    return next(
      new AppError(
        'Missing Bearer JWT token in Authorization header for stateless Decision API.',
        401,
        'JWT_MISSING'
      )
    );
  }

  const token = authHeader.slice(7).trim();
  try {
    const payload = jwt.verify(token, getJwtSecret(), { issuer: 'rulecanvas-ennorm' });
    req.jwtPayload = payload;
    return next();
  } catch (err) {
    return next(
      new AppError(
        `JWT verification failed: ${err.message}`,
        401,
        'JWT_INVALID'
      )
    );
  }
}
