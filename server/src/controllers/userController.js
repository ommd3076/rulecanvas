import mongoose from 'mongoose';
import User from '../models/User.js';
import { AppError, asyncHandler } from '../middleware/errorHandler.js';
import { RATE_LIMIT_POLICY_METADATA } from '../middleware/rateLimiter.js';

/**
 * Governance & RBAC Administration Controller.
 * Lets admin users inspect/update team roles and inspect active Express sessions in MongoDB.
 */
export const listUsersAndSessions = asyncHandler(async (req, res) => {
  const users = await User.find().select('-passwordHash').sort({ createdAt: 1 }).lean();

  let activeSessions = [];
  try {
    const sessionsCol = mongoose.connection.db.collection('sessions');
    const docs = await sessionsCol.find().sort({ expires: -1 }).limit(25).toArray();
    activeSessions = docs.map((doc) => {
      const sessObj = typeof doc.session === 'string' ? JSON.parse(doc.session) : doc.session;
      return {
        sessionId: String(doc._id),
        expires: doc.expires,
        passportUserId: sessObj?.passport?.user || null,
        isCurrentSession: String(doc._id) === req.sessionID,
      };
    });
  } catch {
    activeSessions = [];
  }

  res.json({
    ok: true,
    users: users.map((u) => ({
      id: String(u._id),
      name: u.name,
      email: u.email,
      role: u.role,
      department: u.department,
      active: u.active,
      lastLoginAt: u.lastLoginAt,
      createdAt: u.createdAt,
    })),
    activeSessions,
    rateLimits: RATE_LIMIT_POLICY_METADATA,
  });
});

export const updateUserRole = asyncHandler(async (req, res) => {
  const { role, active } = req.body;
  const user = await User.findById(req.params.id);

  if (!user) {
    throw new AppError('User not found.', 404, 'USER_NOT_FOUND');
  }

  if (role && !['admin', 'architect', 'reviewer'].includes(role)) {
    throw new AppError('Invalid role specified.', 400, 'INVALID_ROLE');
  }

  // Guard against removing the last active administrator
  if (user.role === 'admin' && (role && role !== 'admin' || active === false)) {
    const adminCount = await User.countDocuments({ role: 'admin', active: true });
    if (adminCount <= 1) {
      throw new AppError(
        'Cannot demote or deactivate the sole active administrator.',
        400,
        'LAST_ADMIN_GUARD'
      );
    }
  }

  if (role) user.role = role;
  if (typeof active === 'boolean') user.active = active;
  await user.save();

  res.json({ ok: true, user: user.toSafeJSON() });
});
