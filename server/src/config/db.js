import mongoose from 'mongoose';

/**
 * [Exp 6] Mongoose MongoDB connection helper.
 * Supports both local MongoDB instances and MongoDB Atlas URIs via MONGO_URI.
 */
export async function connectDatabase(mongoUri) {
  const uri = mongoUri || process.env.MONGO_URI || 'mongodb://127.0.0.1:27017/rulecanvas';

  mongoose.set('strictQuery', true);

  await mongoose.connect(uri, {
    serverSelectionTimeoutMS: 8000,
  });

  return mongoose.connection;
}
