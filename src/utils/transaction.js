import mongoose from 'mongoose';

export const withTransaction = (work) => mongoose.connection.transaction(work);
