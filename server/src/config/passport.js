import passport from 'passport';
import { Strategy as LocalStrategy } from 'passport-local';
import User from '../models/User.js';

/**
 * [Exp 9] Passport.js Local Strategy configuration.
 * Authenticates dashboard users via email + bcrypt password verification
 * and stores only the user ID in the Express session store.
 */
export function configurePassport() {
  passport.use(
    new LocalStrategy(
      { usernameField: 'email', passwordField: 'password' },
      async (email, password, done) => {
        try {
          const normalizedEmail = String(email || '').trim().toLowerCase();
          const user = await User.findOne({ email: normalizedEmail });

          if (!user) {
            return done(null, false, { message: 'Invalid email or password.' });
          }

          if (!user.active) {
            return done(null, false, { message: 'Account is deactivated. Contact an administrator.' });
          }

          const isMatch = await user.comparePassword(password);
          if (!isMatch) {
            return done(null, false, { message: 'Invalid email or password.' });
          }

          return done(null, user);
        } catch (err) {
          return done(err);
        }
      }
    )
  );

  passport.serializeUser((user, done) => {
    done(null, user._id.toString());
  });

  passport.deserializeUser(async (id, done) => {
    try {
      const user = await User.findById(id).select('-passwordHash');
      done(null, user || false);
    } catch (err) {
      done(err);
    }
  });
}
