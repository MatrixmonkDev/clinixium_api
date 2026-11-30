import pool from '../../../config/database.js';
import { getCurrentTimestampString } from '../../../utils/timestamp.js';
import { VERIFICATION_STATUS } from '../types/verificationTypes.js';

export class NpiVerificationService {
  static async verify(npiNumber, physicianId) {
    try {
      // Call CMS NPPES API (version 2.1)
      const response = await fetch(
        `https://npiregistry.cms.hhs.gov/api/?version=2.1&number=${npiNumber}`
      );
      
      if (!response.ok) {
        throw new Error(`CMS API error: ${response.status}`);
      }
      
      const data = await response.json();
      
      // Check if NPI is valid
      if (!data.results || data.results.length === 0) {
        return {
          success: false,
          status: VERIFICATION_STATUS.FAILED,
          error: 'NPI not found in CMS registry',
        };
      }
      
      const npiData = data.results[0];
      const basic = npiData.basic;
      
      // Check if NPI is active (status: 'A')
      if (basic.status !== 'A') {
        return {
          success: false,
          status: VERIFICATION_STATUS.FAILED,
          error: `NPI status is not active (current: ${basic.status})`,
        };
      }
      
      // Optional: Verify name matches (you can uncomment if needed)
      // const physician = await pool.execute('SELECT first_name, last_name FROM physicians WHERE id = ?', [physicianId]);
      // if (physician[0][0].first_name.toLowerCase() !== basic.first_name.toLowerCase() ||
      //     physician[0][0].last_name.toLowerCase() !== basic.last_name.toLowerCase()) {
      //   return {
      //     success: false,
      //     status: VERIFICATION_STATUS.MANUAL_REVIEW,
      //     error: 'Name mismatch with CMS registry',
      //   };
      // }
      
      // Update database with verification result
      const now = getCurrentTimestampString();
      await pool.execute(
        `UPDATE physicians 
         SET npi_verification_status = ?, 
             npi_verified_at = ?, 
             npi_verification_error = NULL,
             npi_raw_data = ?
         WHERE id = ?`,
        [VERIFICATION_STATUS.VERIFIED, now, JSON.stringify(npiData), physicianId]
      );
      
      return {
        success: true,
        status: VERIFICATION_STATUS.VERIFIED,
        data: npiData,
      };
      
    } catch (error) {
      // Update database with error
      await pool.execute(
        `UPDATE physicians 
         SET npi_verification_status = ?, 
             npi_verification_error = ?
         WHERE id = ?`,
        [VERIFICATION_STATUS.FAILED, error.message, physicianId]
      );
      
      return {
        success: false,
        status: VERIFICATION_STATUS.FAILED,
        error: error.message,
      };
    }
  }
}
