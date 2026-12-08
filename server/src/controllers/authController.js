import passport from 'passport';
import User from '../models/User.js';
import { AppError, asyncHandler } from '../middleware/errorHandler.js';
import { signApiToken } from '../middleware/jwtAuth.js';

/**
 * Authentication Controller.
 * Bridges stateful Passport/Express-Session cookies for the Governance UI
 * and stateless JWT Bearer tokens for external machine-to-machine decision calls.
 */
export const register = asyncHandler(async (req, res) => {
  const { name, email, password, department } = req.body;
  const normalizedEmail = String(email).trim().toLowerCase();

  const existing = await User.findOne({ email: normalizedEmail });
  if (existing) {
    throw new AppError('An account with that email already exists.', 409, 'EMAIL_EXISTS');
  }

  const user = await User.create({
    name,
    email: normalizedEmail,
    passwordHash: password,
    role: 'reviewer', // Enforce least-privilege default for self-registration
    department: department || 'Risk Operations',
    lastLoginAt: new Date(),
  });

  await new Promise((resolve, reject) => {
    req.logIn(user, (err) => (err ? reject(err) : resolve()));
  });

  const jwtToken = signApiToken(user);

  res.status(201).json({
    ok: true,
    user: user.toSafeJSON(),
    jwtToken,
    sessionId: req.sessionID,
  });
});

export const login = (req, res, next) => {
  passport.authenticate('local', (err, user, info) => {
    if (err) return next(err);
    if (!user) {
      return next(new AppError(info?.message || 'Invalid credentials.', 401, 'AUTH_FAILED'));
    }

    return req.logIn(user, async (loginErr) => {
      if (loginErr) return next(loginErr);

      user.lastLoginAt = new Date();
      await user.save();

      const jwtToken = signApiToken(user);
      return res.json({
        ok: true,
        user: user.toSafeJSON(),
        jwtToken,
        sessionId: req.sessionID,
      });
    });
  })(req, res, next);
};

export const logout = asyncHandler(async (req, res) => {
  await new Promise((resolve, reject) => {
    req.logout((err) => {
      if (err) return reject(err);
      if (req.session) {
        return req.session.destroy((destroyErr) => {
          if (destroyErr) return reject(destroyErr);
          return resolve();
        });
      }
      return resolve();
    });
  });

  res.clearCookie('rulecanvas.sid');
  res.json({ ok: true, message: 'Signed out cleanly.' });
});

export const getCurrentUser = asyncHandler(async (req, res) => {
  res.json({
    ok: true,
    user: req.user.toSafeJSON ? req.user.toSafeJSON() : req.user,
    authMethod: req.authMethod || 'session',
    sessionId: req.sessionID || null,
    sessionExpiresAt: req.session?.cookie?.expires || null,
  });
});

export const mintJwtToken = asyncHandler(async (req, res) => {
  const scope = req.body?.scope || 'evaluate:all';
  const token = signApiToken(req.user, scope);
  res.json({
    ok: true,
    token,
    expiresIn: '12h',
    issuer: 'rulecanvas-ennorm',
    subject: req.user.email,
    role: req.user.role,
    scope,
  });
});
