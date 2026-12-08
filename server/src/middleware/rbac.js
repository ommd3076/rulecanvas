import jwt from 'jsonwebtoken';
import User from '../models/User.js';
import { AppError } from './errorHandler.js';

/**
 * [Exp 10] Role-Based Access Control (RBAC) middleware.
 * - requireAuth accepts either an active Passport Express Session OR a valid Bearer JWT,
 *   ensuring seamless dashboard cookies and API token authentication.
 * - authorizeRoles restricts sensitive routes (compile/publish, review adjudication, user admin).
 */
export async function requireAuth(req, res, next) {
  try {
    // 1. Stateful Express session via Passport
    if (req.isAuthenticated && req.isAuthenticated() && req.user) {
      req.authMethod = 'session';
      return next();
    }

    // 2. Fallback to Stateless JWT Bearer token
    const authHeader = req.headers.authorization || '';
    if (authHeader.startsWith('Bearer ')) {
      const token = authHeader.slice(7).trim();
      const secret = process.env.JWT_SECRET || 'ennorm-rulecanvas-jwt-secret-dev';
      const decoded = jwt.verify(token, secret);
      const user = await User.findById(decoded.sub).select('-passwordHash');
      if (!user || !user.active) {
        return next(new AppError('Account not found or inactive.', 401, 'UNAUTHORIZED'));
      }
      req.user = user;
      req.authMethod = 'jwt';
      return next();
    }

    return next(new AppError('Authentication required. Please sign in.', 401, 'UNAUTHORIZED'));
  } catch (err) {
    return next(new AppError('Invalid or expired authentication credentials.', 401, 'UNAUTHORIZED'));
  }
}

export function authorizeRoles(...allowedRoles) {
  return (req, res, next) => {
    if (!req.user) {
      return next(new AppError('Authentication required.', 401, 'UNAUTHORIZED'));
    }
    if (!allowedRoles.includes(req.user.role)) {
      return next(
        new AppError(
          `Role "${req.user.role}" is not permitted to perform this action. Required: ${allowedRoles.join(', ')}.`,
          403,
          'FORBIDDEN'
        )
      );
    }
    return next();
  };
}
