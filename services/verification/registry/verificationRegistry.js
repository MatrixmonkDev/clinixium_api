import { VERIFICATION_TYPES } from '../types/verificationTypes.js';
import { NpiVerificationService } from '../services/npiVerificationService.js';
import { LicenseVerificationService } from '../services/licenseVerificationService.js';

// Registry of verification services
// Add new verification types here as needed
export const verificationRegistry = {
  [VERIFICATION_TYPES.NPI]: NpiVerificationService,
  [VERIFICATION_TYPES.MEDICAL_LICENSE]: LicenseVerificationService,
  // Add more verification types here:
  // [VERIFICATION_TYPES.BOARD_CERTIFICATION]: BoardCertificationService,
};

// Get verification service by type
export function getVerificationService(type) {
  const service = verificationRegistry[type];
  if (!service) {
    throw new Error(`Unknown verification type: ${type}`);
  }
  return service;
}

export default verificationRegistry;
