import mongoose from 'mongoose';

mongoose.set('strictQuery', true);

export async function connectDatabase(uri) {
  await mongoose.connect(uri, {
    maxPoolSize: 20,
    minPoolSize: 2,
    serverSelectionTimeoutMS: 5000,
    socketTimeoutMS: 45000,
  });
  await Promise.all(Object.values(mongoose.models).map((model) => model.init()));
}

export const disconnectDatabase = () => mongoose.disconnect();
