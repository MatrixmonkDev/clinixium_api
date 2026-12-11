import pool from '../../../config/database.js';

class WorkspaceAccessLog {
  /**
   * Log an access event
   */
  static async log(projectId, userType, userId, event, ip = null, userAgent = null) {
    const [result] = await pool.execute(
      `INSERT INTO workspace_access_log
       (project_id, user_type, user_id, event, ip, user_agent, created_at, record_status)
       VALUES (?, ?, ?, ?, ?, ?, NOW(), 1)`,
      [projectId, userType, userId, event, ip, userAgent]
    );
    return result.insertId;
  }

  /**
   * Get logs for a project
   */
  static async getByProject(projectId, limit = 100, offset = 0) {
    const [rows] = await pool.execute(
      `SELECT wal.*,
              CASE wal.user_type
                WHEN 'developer' THEN (SELECT user_name FROM developer_mst WHERE id = wal.user_id)
                WHEN 'physician' THEN (SELECT CONCAT(first_name, ' ', last_name) FROM physicians WHERE id = wal.user_id)
                WHEN 'admin' THEN (SELECT user_name FROM admin_mst WHERE id = wal.user_id)
              END as user_name
       FROM workspace_access_log wal
       WHERE wal.project_id = ? AND wal.record_status = 1
       ORDER BY wal.created_at DESC
       LIMIT ? OFFSET ?`,
      [projectId, limit, offset]
    );
    return rows;
  }

  /**
   * Get all logs (including those without project_id, like host approvals)
   */
  static async getAll(limit = 100, offset = 0) {
    const [rows] = await pool.execute(
      `SELECT wal.*,
              CASE wal.user_type
                WHEN 'developer' THEN (SELECT user_name FROM developer_mst WHERE id = wal.user_id)
                WHEN 'physician' THEN (SELECT CONCAT(first_name, ' ', last_name) FROM physicians WHERE id = wal.user_id)
                WHEN 'admin' THEN (SELECT user_name FROM admin_mst WHERE id = wal.user_id)
              END as user_name,
              vp.project_code, vp.project_title
       FROM workspace_access_log wal
       LEFT JOIN validation_projects vp ON wal.project_id = vp.id
       WHERE wal.record_status = 1
       ORDER BY wal.created_at DESC
       LIMIT ? OFFSET ?`,
      [limit, offset]
    );
    return rows;
  }

  /**
   * Get logs for a user
   */
  static async getByUser(userType, userId, limit = 100, offset = 0) {
    const [rows] = await pool.execute(
      `SELECT wal.*, vp.project_code, vp.project_title
       FROM workspace_access_log wal
       JOIN validation_projects vp ON wal.project_id = vp.id
       WHERE wal.user_type = ? AND wal.user_id = ? AND wal.record_status = 1
       ORDER BY wal.created_at DESC
       LIMIT ? OFFSET ?`,
      [userType, userId, limit, offset]
    );
    return rows;
  }

  /**
   * Get statistics for a project
   */
  static async getProjectStats(projectId) {
    const [rows] = await pool.execute(
      `SELECT event, COUNT(*) as count
       FROM workspace_access_log
       WHERE project_id = ? AND record_status = 1
       GROUP BY event`,
      [projectId]
    );

    const stats = {};
    rows.forEach(row => {
      stats[row.event] = row.count;
    });
    return stats;
  }

  /**
   * Soft delete logs (for cleanup)
   */
  static async softDelete(id) {
    const [result] = await pool.execute(
      `UPDATE workspace_access_log
       SET record_status = 0
       WHERE id = ?`,
      [id]
    );
    return result.affectedRows > 0;
  }

  /**
   * Delete old logs (cleanup job)
   */
  static async deleteOlderThan(days = 90) {
    const [result] = await pool.execute(
      `DELETE FROM workspace_access_log
       WHERE created_at < DATE_SUB(NOW(), INTERVAL ? DAY)`,
      [days]
    );
    return result.affectedRows;
  }
}

export default WorkspaceAccessLog;
