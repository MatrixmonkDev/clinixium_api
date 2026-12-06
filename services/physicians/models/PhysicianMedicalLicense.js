import pool from '../../../config/database.js';
import { getCurrentTimestampString } from '../../../utils/timestamp.js';

class PhysicianMedicalLicense {
  static async create(data) {
    const { physician_id, license_number, state, state_id, expiry_date } = data;
    const now = getCurrentTimestampString();

    const query = `
      INSERT INTO physician_medical_licenses (physician_id, license_number, state, state_id, expiry_date, created_at)
      VALUES (?, ?, ?, ?, ?, ?)
    `;

    const [result] = await pool.execute(query, [physician_id, license_number, state, state_id, expiry_date, now]);
    return result.insertId;
  }

  static async findByPhysicianId(physicianId) {
    const query = `
      SELECT * FROM physician_medical_licenses
      WHERE physician_id = ? AND status = 1
      ORDER BY expiry_date ASC
    `;

    const [rows] = await pool.execute(query, [physicianId]);
    return rows;
  }

  static async deleteByPhysicianId(physicianId) {
    const query = 'DELETE FROM physician_medical_licenses WHERE physician_id = ?';
    await pool.execute(query, [physicianId]);
  }

  static async delete(id) {
    const query = 'DELETE FROM physician_medical_licenses WHERE id = ?';
    await pool.execute(query, [id]);
  }

  static async getLicenseVerificationStatus(licenseId) {
    const query = `
      SELECT id, license_number, state, verification_status, verified_at,
             verification_error, verification_raw_data
      FROM physician_medical_licenses
      WHERE id = ?
    `;
    const [rows] = await pool.execute(query, [licenseId]);
    return rows[0];
  }

  static async getLicensesWithVerificationStatus(physicianId) {
    const query = `
      SELECT id, license_number, state, expiry_date, verification_status,
             verified_at, verification_error, verification_raw_data
      FROM physician_medical_licenses
      WHERE physician_id = ? AND status = 1
      ORDER BY created_at DESC
    `;
    const [rows] = await pool.execute(query, [physicianId]);
    return rows;
  }

  static async updateLicenseVerificationStatus(licenseId, status, error = null, rawData = null) {
    const now = getCurrentTimestampString();
    const verifiedAt = status === 'verified' ? now : null;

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

export default PhysicianMedicalLicense;
