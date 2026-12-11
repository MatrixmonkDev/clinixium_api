import pool from '../../../config/database.js';

class KasmHost {
  /**
   * Find or create a Kasm host for a developer
   */
  static async findOrCreate(developerId, host) {
    const connection = await pool.getConnection();
    try {
      await connection.beginTransaction();

      // Try to find existing host
      const [existing] = await connection.execute(
        `SELECT id, status, checklist_confirmed_at, rejection_reason
         FROM kasm_hosts
         WHERE developer_id = ? AND host = ? AND record_status = 1
         FOR UPDATE`,
        [developerId, host]
      );

      if (existing.length > 0) {
        await connection.commit();
        return existing[0];
      }

      // Create new host
      const [result] = await connection.execute(
        `INSERT INTO kasm_hosts (developer_id, host, status, created_at, updated_at, record_status)
         VALUES (?, ?, 'pending', NOW(), NOW(), 1)`,
        [developerId, host]
      );

      await connection.commit();

      return {
        id: result.insertId,
        developer_id: developerId,
        host,
        status: 'pending',
        checklist_confirmed_at: null,
        rejection_reason: null
      };
    } catch (error) {
      await connection.rollback();
      throw error;
    } finally {
      connection.release();
    }
  }

  /**
   * Get host by ID
   */
  static async findById(hostId) {
    const [rows] = await pool.execute(
      `SELECT kh.*, dm.user_name, dm.user_mname, dm.user_lname, dm.user_email,
              CONCAT(dm.user_name, ' ', COALESCE(dm.user_mname, ''), ' ', COALESCE(dm.user_lname, '')) as developer_full_name
       FROM kasm_hosts kh
       JOIN developer_mst dm ON kh.developer_id = dm.id
       WHERE kh.id = ? AND kh.record_status = 1`,
      [hostId]
    );
    return rows.length > 0 ? rows[0] : null;
  }

  /**
   * List hosts with optional status filter
   */
  static async list(status = null, limit = 50, offset = 0) {
    let query = `
      SELECT kh.*, dm.user_name, dm.user_mname, dm.user_lname, dm.user_email,
              CONCAT(dm.user_name, ' ', COALESCE(dm.user_mname, ''), ' ', COALESCE(dm.user_lname, '')) as developer_full_name
      FROM kasm_hosts kh
      JOIN developer_mst dm ON kh.developer_id = dm.id
      WHERE kh.record_status = 1
    `;
    const params = [];

    if (status) {
      query += ' AND kh.status = ?';
      params.push(status);
    }

    query += ' ORDER BY kh.created_at DESC LIMIT ? OFFSET ?';
    params.push(limit, offset);

    const [rows] = await pool.execute(query, params);
    return rows;
  }

  /**
   * Update host status (approve/reject)
   */
  static async updateStatus(hostId, status, reviewedBy, reason = null) {
    const connection = await pool.getConnection();
    try {
      await connection.beginTransaction();

      const [result] = await connection.execute(
        `UPDATE kasm_hosts
         SET status = ?,
             rejection_reason = ?,
             reviewed_by = ?,
             reviewed_at = NOW(),
             updated_at = NOW()
         WHERE id = ? AND record_status = 1`,
        [status, reason, reviewedBy, hostId]
      );

      await connection.commit();
      return result.affectedRows > 0;
    } catch (error) {
      await connection.rollback();
      throw error;
    } finally {
      connection.release();
    }
  }

  /**
   * Confirm checklist for a host
   */
  static async confirmChecklist(hostId) {
    const [result] = await pool.execute(
      `UPDATE kasm_hosts
       SET checklist_confirmed_at = NOW(),
           updated_at = NOW()
       WHERE id = ? AND record_status = 1`,
      [hostId]
    );
    return result.affectedRows > 0;
  }

  /**
   * Get hosts by developer ID
   */
  static async getByDeveloperId(developerId) {
    const [rows] = await pool.execute(
      `SELECT * FROM kasm_hosts
       WHERE developer_id = ? AND record_status = 1
       ORDER BY created_at DESC`,
      [developerId]
    );
    return rows;
  }

  /**
   * Soft delete a host
   */
  static async softDelete(hostId) {
    const [result] = await pool.execute(
      `UPDATE kasm_hosts
       SET record_status = 0, updated_at = NOW()
       WHERE id = ?`,
      [hostId]
    );
    return result.affectedRows > 0;
  }
}

export default KasmHost;
