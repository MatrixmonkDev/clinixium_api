import { verificationQueue } from './verificationQueue.js';
import { getVerificationService } from '../registry/verificationRegistry.js';
import { VERIFICATION_TYPES } from '../types/verificationTypes.js';

// Register processors for each verification type
async function processVerificationJob(job) {
  const type = job.name;
  const data = job.data;
  
  try {
    // Get the appropriate verification service
    const service = getVerificationService(type);
    
    // Call the verify method with the data
    const result = await service.verify(
      data.npiNumber || data.licenseNumber,
      data.physicianId,
      data.state // optional, for license verification
    );
    
    console.log(`Verification completed: ${type} - ${result.status}`);
    
    return result;
  } catch (error) {
    console.error(`Verification failed: ${type}`, error.message);
    throw error;
  }
}

// Register processor for NPI verification
verificationQueue.process(VERIFICATION_TYPES.NPI, processVerificationJob);

// Register processor for medical license verification (future)
verificationQueue.process(VERIFICATION_TYPES.MEDICAL_LICENSE, processVerificationJob);

// Register processor for board certification verification (future)
verificationQueue.process(VERIFICATION_TYPES.BOARD_CERTIFICATION, processVerificationJob);

// Handle job events
verificationQueue.on('completed', (job, result) => {
  console.log(`Job completed: ${job.id} - ${job.name} - ${result.status}`);
});

verificationQueue.on('failed', (job, err) => {
  console.error(`Job failed: ${job.id} - ${job.name}`, err.message);
});

console.log('Verification Worker started');
