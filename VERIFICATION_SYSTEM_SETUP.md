# NPI Verification System Setup

## Overview
A scalable verification system using Bull queue for NPI verification (now) and medical license verification (future).

## Files Created

### 1. Core Infrastructure
- `config/redis.js` - Redis connection configuration
- `services/verification/types/verificationTypes.js` - Verification type constants
- `services/verification/queue/verificationQueue.js` - Bull queue setup with helper functions
- `services/verification/queue/verificationWorker.js` - Generic worker for all verification types
- `workers/startWorker.js` - Worker entry point

### 2. Verification Services
- `services/verification/services/npiVerificationService.js` - NPI verification with CMS NPPES API
- `services/verification/services/licenseVerificationService.js` - Placeholder for medical license verification
- `services/verification/registry/verificationRegistry.js` - Registry to map verification types to services

### 3. Database
- `database/migrations/add_verification_fields.sql` - Adds verification fields to physicians and physician_medical_licenses tables

## Files Modified

### 1. `services/physicians/controllers/physicianAuthController.js`
- Added commented imports for verification queue
- Added commented NPI verification logic in `completeStep3` method (lines 896-916)

### 2. `services/physicians/models/Physician.js`
- Added commented verification methods at end of class

### 3. `.env.example`
- Added Redis configuration variables

### 4. `package.json`
- Added `bull` and `ioredis` dependencies

## Database Schema Changes

The migration adds these fields to `physicians` table:
- `npi_verification_status` ENUM('pending', 'verified', 'failed', 'manual_review')
- `npi_verified_at` DATETIME (default NULL)
- `npi_verification_error` TEXT
- `npi_raw_data` JSON

And to `physician_medical_licenses` table (for future use):
- `verification_status` ENUM('pending', 'verified', 'failed', 'manual_review')
- `verified_at` DATETIME (default NULL)
- `verification_error` TEXT
- `verification_raw_data` JSON

## How to Enable NPI Verification

### Step 1: Run Database Migration
```bash
mysql -u root -p clinixium < database/migrations/add_verification_fields.sql
```

### Step 2: Start Redis (Docker - Recommended for Windows)
```bash
docker run -d -p 6379:6379 --name redis redis:alpine
```

Or install Redis natively on Linux:
```bash
sudo apt-get install redis-server
sudo systemctl start redis
```

### Step 3: Add Redis Configuration to `.env`
Add these lines to your `.env` file:
```
REDIS_HOST=localhost
REDIS_PORT=6379
REDIS_PASSWORD=
```

### Step 4: Uncomment Code in `physicianAuthController.js`

Uncomment lines 24-26 (imports):
```javascript
import { addVerificationJob } from '../../../services/verification/queue/verificationQueue.js';
import { VERIFICATION_TYPES } from '../../../services/verification/types/verificationTypes.js';
```

Uncomment lines 896-916 (NPI verification logic in completeStep3):
```javascript
// Set NPI verification status to pending
await connection.execute(
  'UPDATE physicians SET npi_verification_status = ? WHERE id = ?',
  ['pending', physicianId]
);

// Add NPI verification job to queue
await addVerificationJob(VERIFICATION_TYPES.NPI, {
  physicianId,
  npiNumber: npi_number
}, {
  priority: 1,
  delay: 1000
});
```

### Step 5: Uncomment Code in `Physician.js`

Uncomment the verification methods at the end of the class (lines 156-176).

### Step 6: Start the Worker

In a separate terminal:
```bash
node workers/startWorker.js
```

### Step 7: Start Your API Server

In another terminal:
```bash
npm run dev
```

## How NPI Verification Works

1. Physician submits NPI in Step 3
2. NPI is saved to database with status `pending`
3. Job is added to Bull queue
4. Background worker picks up the job
5. Worker calls CMS NPPES API (version 2.1)
6. API response is validated:
   - NPI must exist in registry
   - Status must be 'A' (active)
   - Optional: Name can be verified against physician's name (commented in code)
7. Database is updated with:
   - `npi_verification_status` = 'verified' or 'failed'
   - `npi_verified_at` = timestamp (if verified)
   - `npi_verification_error` = error message (if failed)
   - `npi_raw_data` = full API response (JSON)
8. If API call fails, Bull retries up to 3 times with exponential backoff

## Adding Medical License Verification Later

When you're ready to add medical license verification:

### Step 1: Implement the Service
Edit `services/verification/services/licenseVerificationService.js`:
```javascript
export class LicenseVerificationService {
  static async verify(licenseNumber, state, physicianId) {
    // Call your license verification API here
    // (paid service or state medical board API)
    
    const result = await callLicenseVerificationAPI(licenseNumber, state);
    
    if (result.valid) {
      await pool.execute(
        `UPDATE physician_medical_licenses 
         SET verification_status = 'verified', 
             verified_at = NOW(),
             verification_raw_data = ?
         WHERE physician_id = ? AND license_number = ?`,
        [JSON.stringify(result), physicianId, licenseNumber]
      );
    }
```
    
    return result;
  }
}
```

### Step 2: Add Job Wherever Needed
```javascript
import { addVerificationJob } from '../../../services/verification/queue/verificationQueue.js';
import { VERIFICATION_TYPES } from '../../../services/verification/types/verificationTypes.js';

await addVerificationJob(VERIFICATION_TYPES.MEDICAL_LICENSE, {
  physicianId,
  licenseNumber: '12345',
  state: 'CA'
});
```

### Step 3: No Other Changes Needed!
- The queue and worker already handle it
- The registry automatically routes to the right service

## Adding New Verification Types

To add a new verification type (e.g., board certification):

### Step 1: Add Type Constant
In `services/verification/types/verificationTypes.js`:
```javascript
export const VERIFICATION_TYPES = {
  NPI: 'npi_verification',
  MEDICAL_LICENSE: 'medical_license_verification',
  BOARD_CERTIFICATION: 'board_certification_verification', // Add this
};
```

### Step 2: Create Service
Create `services/verification/services/boardCertificationService.js`:
```javascript
import { VERIFICATION_STATUS } from '../types/verificationTypes.js';

export class BoardCertificationService {
  static async verify(certificationId, physicianId) {
    // Your verification logic here
    return { success: true, status: VERIFICATION_STATUS.VERIFIED };
  }
}
```

### Step 3: Register Service
In `services/verification/registry/verificationRegistry.js`:
```javascript
import { BoardCertificationService } from '../services/boardCertificationService.js';

export const verificationRegistry = {
  [VERIFICATION_TYPES.NPI]: NpiVerificationService,
  [VERIFICATION_TYPES.MEDICAL_LICENSE]: LicenseVerificationService,
  [VERIFICATION_TYPES.BOARD_CERTIFICATION]: BoardCertificationService, // Add this
};
```

### Step 4: Add Job
```javascript
await addVerificationJob(VERIFICATION_TYPES.BOARD_CERTIFICATION, {
  physicianId,
  certificationId: 'ABC123'
});
```

## Production Deployment

### Option 1: Native Redis on Linux Server
```bash
# Install Redis
sudo apt-get install redis-server
sudo systemctl start redis
sudo systemctl enable redis

# Install dependencies
npm install

# Run migration
mysql -u root -p clinixium < database/migrations/add_verification_fields.sql

# Start with PM2
pm2 start server.js --name "api"
pm2 start workers/startWorker.js --name "verification-worker"
```

### Option 2: Docker for Redis
```bash
# Start Redis container
docker run -d -p 6379:6379 --name redis redis:alpine

# Or use docker-compose
docker-compose up -d
```

### Option 3: Cloud Redis (Redis Cloud, AWS ElastiCache)
Update `.env`:
```
REDIS_HOST=your-redis-cloud-url.com
REDIS_PORT=12345
REDIS_PASSWORD=your-password
```

## Monitoring

You can add Bull Board for web UI monitoring (optional):
```bash
npm install bull-board
```

Then add to your server.js to view queue status at `/admin/queues`.

## Troubleshooting

### Redis Connection Failed
- Check if Redis is running: `docker ps` or `sudo systemctl status redis`
- Verify REDIS_HOST and REDIS_PORT in `.env`

### Worker Not Processing Jobs
- Check if worker is running
- Check worker console for errors
- Verify Redis connection

### NPI Verification Failing
- Check CMS NPPES API status
- Verify NPI number format (10 digits)
- Check network connectivity to `npiregistry.cms.hhs.gov`

## Notes

- Current implementation only validates NPI exists and is active
- Name matching is commented out - uncomment if you want stricter validation
- Raw API response is stored in `npi_raw_data` for reference
- Failed verifications are retried 3 times with exponential backoff
- Worker processes jobs in parallel (configurable via Bull concurrency option)
