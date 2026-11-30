// Verification type constants
export const VERIFICATION_TYPES = {
  NPI: 'npi_verification',
  MEDICAL_LICENSE: 'medical_license_verification',
  BOARD_CERTIFICATION: 'board_certification_verification',
};

export const VERIFICATION_STATUS = {
  PENDING: 'pending',
  VERIFIED: 'verified',
  FAILED: 'failed',
  MANUAL_REVIEW: 'manual_review',
};

export default { VERIFICATION_TYPES, VERIFICATION_STATUS };
