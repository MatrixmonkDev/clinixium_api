import pool from '../../../config/database.js';
import { v4 as uuidv4 } from 'uuid';
import { getCurrentTimestampString } from '../../../utils/timestamp.js';

class ProfileChangeAuditLog {
  static async create(data) {
    const {
      user_type,
      user_id,
      table_name,
      old_data,
      new_data,
      changed_fields,
      changed_by_user_type,
      changed_by_user_id,
      ip_address = null,
      user_agent = null,
    } = data;

    const log_uuid = uuidv4();
    const now = getCurrentTimestampString();
    const query = `
      INSERT INTO profile_change_audit_log (
        log_uuid, user_type, user_id, table_name, old_data, new_data,
        changed_fields, changed_by_user_type, changed_by_user_id,
        ip_address, user_agent, request_status, submitted_at, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending', ?, ?, ?)
    `;

    const [result] = await pool.execute(query, [
      log_uuid,
      user_type,
      user_id,
      table_name,
      JSON.stringify(old_data),
      JSON.stringify(new_data),
      JSON.stringify(changed_fields),
      changed_by_user_type,
      changed_by_user_id,
      ip_address,
      user_agent,
      now,
      now,
      now,
    ]);

    return {
      id: result.insertId,
      log_uuid,
    };
  }

  static async findById(id) {
    const query = 'SELECT * FROM profile_change_audit_log WHERE id = ?';
    const [rows] = await pool.execute(query, [id]);
    return rows[0];
  }

  static async findByUUID(log_uuid) {
    const query = 'SELECT * FROM profile_change_audit_log WHERE log_uuid = ?';
    const [rows] = await pool.execute(query, [log_uuid]);
    return rows[0];
  }

  static async getPendingRequests(limit = 50, offset = 0) {
    const query = `
      SELECT pcl.*, 
        CASE pcl.user_type 
          WHEN 'P' THEN (SELECT CONCAT(first_name, ' ', last_name) FROM physicians WHERE id = pcl.user_id)
          WHEN 'D' THEN (SELECT CONCAT(user_name, ' ', COALESCE(user_lname, '')) FROM developer_mst WHERE id = pcl.user_id)
        END as user_name,
        CASE pcl.user_type 
          WHEN 'P' THEN (SELECT email FROM physicians WHERE id = pcl.user_id)
          WHEN 'D' THEN (SELECT user_email FROM developer_mst WHERE id = pcl.user_id)
        END as user_email
      FROM profile_change_audit_log pcl
      WHERE pcl.request_status = 'pending' AND pcl.status = 1
      ORDER BY pcl.submitted_at DESC
      LIMIT ? OFFSET ?
    `;
    const [rows] = await pool.execute(query, [limit, offset]);
    return rows.map(row => ({
      ...row,
      old_data: typeof row.old_data === 'string' ? JSON.parse(row.old_data) : row.old_data,
      new_data: typeof row.new_data === 'string' ? JSON.parse(row.new_data) : row.new_data,
      changed_fields: typeof row.changed_fields === 'string' ? JSON.parse(row.changed_fields) : row.changed_fields,
    }));
  }

  static async getUserPendingRequests(user_type, user_id) {
    try {
      const query = `
        SELECT * FROM profile_change_audit_log
        WHERE user_type = ? AND user_id = ? AND request_status = 'pending' AND status = 1
        ORDER BY submitted_at DESC
      `;
      const [rows] = await pool.execute(query, [user_type, user_id]);
      return rows.map(row => ({
        ...row,
        old_data: typeof row.old_data === 'string' ? JSON.parse(row.old_data) : row.old_data,
        new_data: typeof row.new_data === 'string' ? JSON.parse(row.new_data) : row.new_data,
        changed_fields: typeof row.changed_fields === 'string' ? JSON.parse(row.changed_fields) : row.changed_fields,
      }));
    } catch (error) {
      // If table doesn't exist, return empty array
      if (error.code === 'ER_NO_SUCH_TABLE') {
        return [];
      }
      throw error;
    }
  }

  static async getUserHistory(user_type, user_id, limit = 20) {
    try {
      const query = `
        SELECT * FROM profile_change_audit_log
        WHERE user_type = ? AND user_id = ? AND status = 1
        ORDER BY submitted_at DESC
        LIMIT ?
      `;
      const [rows] = await pool.execute(query, [user_type, user_id, limit]);
      return rows.map(row => ({
        ...row,
        old_data: typeof row.old_data === 'string' ? JSON.parse(row.old_data) : row.old_data,
        new_data: typeof row.new_data === 'string' ? JSON.parse(row.new_data) : row.new_data,
        changed_fields: typeof row.changed_fields === 'string' ? JSON.parse(row.changed_fields) : row.changed_fields,
      }));
    } catch (error) {
      // If table doesn't exist, return empty array
      if (error.code === 'ER_NO_SUCH_TABLE') {
        return [];
      }
      throw error;
    }
  }

  static async updateStatus(id, data) {
    const {
      request_status,
      reviewed_by = null,
      admin_notes = null,
      reason_for_rejection = null,
    } = data;

    const fields = ['request_status = ?'];
    const values = [request_status];

    if (reviewed_by !== null) {
      fields.push('reviewed_by = ?');
      values.push(reviewed_by);
    }

    if (admin_notes !== null) {
      fields.push('admin_notes = ?');
      values.push(admin_notes);
    }

    if (reason_for_rejection !== null) {
      fields.push('reason_for_rejection = ?');
      values.push(reason_for_rejection);
    }

    const now = getCurrentTimestampString();
    fields.push('reviewed_at = ?');
    values.push(now);
    fields.push('updated_at = ?');
    values.push(now);
    values.push(id);

    const query = `UPDATE profile_change_audit_log SET ${fields.join(', ')} WHERE id = ?`;
    await pool.execute(query, values);
  }

  static async cancelRequest(id, user_type, user_id) {
    const now = getCurrentTimestampString();
    const query = `
      UPDATE profile_change_audit_log
      SET request_status = 'cancelled', updated_at = ?
      WHERE id = ? AND user_type = ? AND user_id = ? AND request_status = 'pending'
    `;
    const [result] = await pool.execute(query, [now, id, user_type, user_id]);
    return result.affectedRows > 0;
  }

  static async updateHasPendingFlag(user_type, user_id, hasPending) {
    const tableName = user_type === 'P' ? 'physicians' : 'developer_mst';
    const query = `UPDATE ${tableName} SET has_pending_updates = ? WHERE id = ?`;
    await pool.execute(query, [hasPending ? 1 : 0, user_id]);
  }

  static async getStatistics() {
    const query = `
      SELECT
        request_status,
        COUNT(*) as count
      FROM profile_change_audit_log
      WHERE status = 1
      GROUP BY request_status
    `;
    const [rows] = await pool.execute(query);
    return rows;
  }

  static async getUserStatistics(user_type, user_id) {
    const query = `
      SELECT
        request_status,
        COUNT(*) as count
      FROM profile_change_audit_log
      WHERE user_type = ? AND user_id = ? AND status = 1
      GROUP BY request_status
    `;
    const [rows] = await pool.execute(query, [user_type, user_id]);
    return rows;
  }
}

export default ProfileChangeAuditLog;
