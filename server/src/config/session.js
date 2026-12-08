import session from 'express-session';
import MongoStore from 'connect-mongo';

/**
 * [Exp 11] Stateful Express Session configuration backed by connect-mongo.
 * Persists authenticated dashboard sessions in MongoDB so logins survive server restarts
 * and can be audited in the Governance console.
 */
export function createSessionMiddleware() {
  const mongoUrl = process.env.MONGO_URI || 'mongodb://127.0.0.1:27017/rulecanvas';
  const secret = process.env.SESSION_SECRET || 'ennorm-rulecanvas-session-secret-dev';
  const isProd = process.env.NODE_ENV === 'production';

  return session({
    name: 'rulecanvas.sid',
    secret,
    resave: false,
    saveUninitialized: false,
    store: MongoStore.create({
      mongoUrl,
      collectionName: 'sessions',
      ttl: 60 * 60 * 24, // 24 hours
      stringify: false,
    }),
    cookie: {
      httpOnly: true,
      sameSite: 'lax',
      secure: isProd,
      maxAge: 1000 * 60 * 60 * 24,
    },
  });
}
