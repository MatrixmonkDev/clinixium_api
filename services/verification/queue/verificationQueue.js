import Queue from 'bull';
import { VERIFICATION_TYPES } from '../types/verificationTypes.js';

export const verificationQueue = new Queue('verification', {
  redis: {
    host: process.env.REDIS_HOST || 'localhost',
    port: parseInt(process.env.REDIS_PORT) || 6379,
    password: process.env.REDIS_PASSWORD,
  },
  defaultJobOptions: {
    attempts: 3,
    backoff: {
      type: 'exponential',
      delay: 5000,
    },
    removeOnComplete: 10,
    removeOnFail: 50,
  },
});

// Helper function to add verification job
export async function addVerificationJob(type, data, options = {}) {
  return await verificationQueue.add(type, data, {
    priority: options.priority || 1,
    delay: options.delay || 1000,
  });
}

export default verificationQueue;
