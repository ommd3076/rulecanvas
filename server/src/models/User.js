import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';

/**
 * [Exp 6-8] User Mongoose model with bcrypt password hashing and RBAC roles.
 * Roles:
 *   - admin: full governance, user/role administration, policy compile/publish, review
 *   - architect: author, edit, compile, publish policies, run shadow-mode drift
 *   - reviewer: adjudicate escalated decision receipts in the Escalation Review Queue
 */
const userSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: true,
      trim: true,
      minlength: 2,
      maxlength: 80,
    },
    email: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
    },
    passwordHash: {
      type: String,
      required: true,
    },
    role: {
      type: String,
      enum: ['admin', 'architect', 'reviewer'],
      default: 'reviewer',
    },
    department: {
      type: String,
      default: 'Risk Governance',
      trim: true,
    },
    active: {
      type: Boolean,
      default: true,
    },
    lastLoginAt: {
      type: Date,
      default: null,
    },
  },
  { timestamps: true }
);

// Hash password automatically before saving when modified
userSchema.pre('save', async function hashPasswordBeforeSave(next) {
  if (!this.isModified('passwordHash')) {
    return next();
  }
  // Avoid double-hashing if already a bcrypt digest
  if (this.passwordHash.startsWith('$2a$') || this.passwordHash.startsWith('$2b$')) {
    return next();
  }
  const salt = await bcrypt.genSalt(10);
  this.passwordHash = await bcrypt.hash(this.passwordHash, salt);
  return next();
});

userSchema.methods.comparePassword = function comparePassword(candidatePassword) {
  return bcrypt.compare(candidatePassword, this.passwordHash);
};

userSchema.methods.toSafeJSON = function toSafeJSON() {
  return {
    id: this._id.toString(),
    name: this.name,
    email: this.email,
    role: this.role,
    department: this.department,
    active: this.active,
    lastLoginAt: this.lastLoginAt,
    createdAt: this.createdAt,
  };
};

const User = mongoose.model('User', userSchema);
export default User;
