import pool from '../../../config/database.js';
import { getCurrentTimestampString } from '../../../utils/timestamp.js';
import { VERIFICATION_STATUS } from '../types/verificationTypes.js';

export class LicenseVerificationService {
  static async verify(licenseNumber, physicianId, licenseId, firstName, lastName, state) {
    try {
      // Fetch physician data if not provided
      if (!firstName || !lastName) {
        const [physician] = await pool.execute(
          'SELECT first_name, last_name FROM physicians WHERE id = ?',
          [physicianId]
        );
        if (physician.length === 0) {
          throw new Error('Physician not found');
        }
        firstName = physician[0].first_name;
        lastName = physician[0].last_name;
      }

      // Call Veriflow API
      const payload = [{
        first_name: firstName,
        last_name: lastName,
        state: state,
        license_number: licenseNumber
      }];

      const response = await fetch('https://api.veriflowapi.com/v1/verify', {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${process.env.VERIFLOW_API_KEY}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify(payload)
      });

      if (!response.ok) {
        throw new Error(`Veriflow API error: ${response.status}`);
      }

      const data = await response.json();

      // Parse Veriflow response
      if (!data || !Array.isArray(data) || data.length === 0) {
        return {
          success: false,
          status: VERIFICATION_STATUS.FAILED,
          error: 'No verification data returned from Veriflow'
        };
      }

      const verificationResult = data[0];

      // Check if license is valid
      if (!verificationResult.valid) {
        await this.updateLicenseVerificationStatus(
          licenseId,
          VERIFICATION_STATUS.FAILED,
          verificationResult.error || 'License verification failed',
          verificationResult
        );

        return {
          success: false,
          status: VERIFICATION_STATUS.FAILED,
          error: verificationResult.error || 'License verification failed'
        };
      }

      // Check if license is active
      if (verificationResult.status !== 'active') {
        await this.updateLicenseVerificationStatus(
          licenseId,
          VERIFICATION_STATUS.FAILED,
          `License status is not active (current: ${verificationResult.status})`,
          verificationResult
        );

        return {
          success: false,
          status: VERIFICATION_STATUS.FAILED,
          error: `License status is not active (current: ${verificationResult.status})`
        };
      }

      // Check expiry date if available
      if (verificationResult.expiry_date) {
        const veriflowExpiry = new Date(verificationResult.expiry_date);
        const today = new Date();

        // Get physician-provided expiry date from database
        const [licenseData] = await pool.execute(
          'SELECT expiry_date FROM physician_medical_licenses WHERE id = ?',
          [licenseId]
        );

        if (licenseData.length > 0 && licenseData[0].expiry_date) {
          const physicianExpiry = new Date(licenseData[0].expiry_date);

          // Compare dates (allow same day)
          const daysDiff = Math.abs(physicianExpiry - veriflowExpiry) / (1000 * 60 * 60 * 24);

          // If dates don't match (more than 1 day difference), update with Veriflow's expiry
          if (daysDiff > 1) {
            await pool.execute(
              'UPDATE physician_medical_licenses SET expiry_date = ? WHERE id = ?',
              [veriflowExpiry, licenseId]
            );
            console.log(`Updated expiry date for license ${licenseId}: ${physicianExpiry.toISOString()} -> ${veriflowExpiry.toISOString()}`);
          }
        }

        if (veriflowExpiry < today) {
          await this.updateLicenseVerificationStatus(
            licenseId,
            VERIFICATION_STATUS.FAILED,
            'License has expired',
            verificationResult
          );

          return {
            success: false,
            status: VERIFICATION_STATUS.FAILED,
            error: 'License has expired'
          };
        }
      }

      // Verification successful - update database
      await this.updateLicenseVerificationStatus(
        licenseId,
        VERIFICATION_STATUS.VERIFIED,
        null,
        verificationResult
      );

      return {
        success: true,
        status: VERIFICATION_STATUS.VERIFIED,
        data: verificationResult
      };

    } catch (error) {
      // Update database with error
      await this.updateLicenseVerificationStatus(
        licenseId,
        VERIFICATION_STATUS.FAILED,
        error.message,
        null
      );

      return {
        success: false,
        status: VERIFICATION_STATUS.FAILED,
        error: error.message
      };
    }
  }

  static async updateLicenseVerificationStatus(licenseId, status, error, rawData) {
    const now = getCurrentTimestampString();
    const verifiedAt = status === VERIFICATION_STATUS.VERIFIED ? now : null;

    await pool.execute(
      `UPDATE physician_medical_licenses
       SET verification_status = ?,
           verified_at = ?,
           verification_error = ?,
           verification_raw_data = ?
       WHERE id = ?`,
      [status, verifiedAt, error, rawData ? JSON.stringify(rawData) : null, licenseId]
    );
  }
}
