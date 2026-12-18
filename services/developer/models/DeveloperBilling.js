import pool from '../../../config/database.js';
import { getCurrentTimestampString } from '../../../utils/timestamp.js';

class DeveloperBilling {
  static async create(data) {
    const {
      developer_id,
      organization_id,
      billing_email,
      billing_phone,
      billing_country_code_id,
      billing_address,
      billing_city,
      billing_state,
      billing_zip_code,
      billing_country_id,
      tax_id,
      trial_ends_at,
      billing_status = 'trial',
    } = data;

    const query = `
      INSERT INTO developer_billing (
        developer_id, organization_id, billing_email, billing_phone, billing_country_code_id,
        billing_address, billing_city, billing_state, billing_zip_code,
        billing_country_id, tax_id, trial_ends_at, billing_status, status, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `;

    const now = getCurrentTimestampString();
    const [result] = await pool.execute(query, [
      developer_id,
      organization_id,
      billing_email ?? null,
      billing_phone ?? null,
      billing_country_code_id ?? null,
      billing_address ?? null,
      billing_city ?? null,
      billing_state ?? null,
      billing_zip_code ?? null,
      billing_country_id ?? null,
      tax_id ?? null,
      trial_ends_at ?? null,
      billing_status,
      1,
      now,
    ]);

    return result.insertId;
  }

  static async findByDeveloperId(developerId) {
    const query = 'SELECT * FROM developer_billing WHERE developer_id = ? AND status = 1';
    const [rows] = await pool.execute(query, [developerId]);
    return rows[0];
  }

  static async update(id, data) {
    const fields = [];
    const values = [];

    for (const [key, value] of Object.entries(data)) {
      // Update if value is provided (allow null for some fields like trial_ends_at)
      if (value !== undefined) {
        fields.push(`${key} = ?`);
        values.push(value);
      }
    }

    if (fields.length === 0) return;

    fields.push('updated_at = ?');
    values.push(getCurrentTimestampString());
    values.push(id);

    const query = `UPDATE developer_billing SET ${fields.join(', ')} WHERE id = ?`;
    await pool.execute(query, values);
  }

  static async deleteByDeveloperId(developerId) {
    const query = 'DELETE FROM developer_billing WHERE developer_id = ?';
    await pool.execute(query, [developerId]);
  }
}

export default DeveloperBilling;
