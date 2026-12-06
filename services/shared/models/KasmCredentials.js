import pool from '../../../config/database.js';
import { getCurrentTimestampString } from '../../../utils/timestamp.js';

class KasmCredentials {
  static async create(data) {
    const {
      developer_mst_id,
      kasm_user_id,
      kasm_username,
      kasm_password,
      kasm_url,
      status = 1,
      created_by,
    } = data;

    const query = `
      INSERT INTO kasm_credentials (
        developer_mst_id, kasm_user_id, kasm_username, kasm_password,
        kasm_url, status, created_at, updated_at, created_by
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `;

    const now = getCurrentTimestampString();
    const [result] = await pool.execute(query, [
      developer_mst_id,
      kasm_user_id ?? null,
      kasm_username,
      kasm_password,
      kasm_url ?? null,
      status,
      now,
      now,
      created_by ?? null,
    ]);

    return result.insertId;
  }

  static async findByDeveloperId(developerMstId) {
    const query = 'SELECT * FROM kasm_credentials WHERE developer_mst_id = ? AND status = 1';
    const [rows] = await pool.execute(query, [developerMstId]);
    return rows[0];
  }

  static async findByKasmUserId(kasmUserId) {
    const query = 'SELECT * FROM kasm_credentials WHERE kasm_user_id = ? AND status = 1';
    const [rows] = await pool.execute(query, [kasmUserId]);
    return rows[0];
  }

  static async findById(id) {
    const query = 'SELECT * FROM kasm_credentials WHERE id = ?';
    const [rows] = await pool.execute(query, [id]);
    return rows[0];
  }

  static async update(id, data) {
    const fields = [];
    const values = [];

    for (const [key, value] of Object.entries(data)) {
      if (value !== undefined) {
        fields.push(`${key} = ?`);
        values.push(value);
      }
    }

    if (fields.length === 0) return;

    fields.push('updated_at = ?');
    values.push(getCurrentTimestampString());
    values.push(id);

    const query = `UPDATE kasm_credentials SET ${fields.join(', ')} WHERE id = ?`;
    await pool.execute(query, values);
  }

  static async updateByDeveloperId(developerMstId, data) {
    const fields = [];
    const values = [];

    for (const [key, value] of Object.entries(data)) {
      if (value !== undefined) {
        fields.push(`${key} = ?`);
        values.push(value);
      }
    }

    if (fields.length === 0) return;

    fields.push('updated_at = ?');
    values.push(getCurrentTimestampString());
    values.push(developerMstId);

    const query = `UPDATE kasm_credentials SET ${fields.join(', ')} WHERE developer_mst_id = ?`;
    await pool.execute(query, values);
  }

  static async softDelete(id, updatedBy = null) {
    const query = `
      UPDATE kasm_credentials
      SET status = 0, updated_at = ?, updated_by = ?
      WHERE id = ?
    `;
    const now = getCurrentTimestampString();
    await pool.execute(query, [now, updatedBy, id]);
  }

  static async softDeleteByDeveloperId(developerMstId, updatedBy = null) {
    const query = `
      UPDATE kasm_credentials
      SET status = 0, updated_at = ?, updated_by = ?
      WHERE developer_mst_id = ?
    `;
    const now = getCurrentTimestampString();
    await pool.execute(query, [now, updatedBy, developerMstId]);
  }

  static async getAllActive() {
    const query = `
      SELECT kc.*, dm.user_name, dm.user_lname, dm.user_email
      FROM kasm_credentials kc
      JOIN developer_mst dm ON kc.developer_mst_id = dm.id
      WHERE kc.status = 1
    `;
    const [rows] = await pool.execute(query);
    return rows;
  }
}

export default KasmCredentials;
