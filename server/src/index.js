import 'dotenv/config';
import { connectDatabase } from './config/db.js';
import { createApp } from './app.js';
import { seedDatabaseIfEmpty } from './seed/seedData.js';

const PORT = Number(process.env.PORT) || 4000;

async function bootstrap() {
  await connectDatabase(process.env.MONGO_URI);
  console.log('[RuleCanvas] Connected to MongoDB.');

  const seeded = await seedDatabaseIfEmpty();
  if (seeded) {
    console.log('[RuleCanvas] Initialized enterprise demo users, policies, and decision receipts.');
  }

  const app = createApp();
  app.listen(PORT, () => {
    console.log(`[RuleCanvas] ENNORM Policy Governance server listening on http://localhost:${PORT}`);
  });
}

bootstrap().catch((err) => {
  console.error('[RuleCanvas] Failed to boot server:', err);
  process.exit(1);
});
