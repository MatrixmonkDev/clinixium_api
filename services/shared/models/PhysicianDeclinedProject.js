import pool from '../../../config/database.js';

class PhysicianDeclinedProject {
  static async create(data) {
    const {
      physician_id,
      project_id,
      decline_reason = null,
    } = data;

    const query = `
      INSERT INTO physician_declined_projects (
        physician_id, project_id, decline_reason, declined_at, created_at, updated_at, is_active
      ) VALUES (?, ?, ?, NOW(), NOW(), NOW(), 1)
    `;

    const [result] = await pool.execute(query, [
      physician_id,
      project_id,
      decline_reason,
    ]);

    return result.insertId;
  }

  static async findByPhysicianAndProject(physicianId, projectId) {
    const query = `
      SELECT * FROM physician_declined_projects
      WHERE physician_id = ? AND project_id = ? AND is_active = 1
    `;
    const [rows] = await pool.execute(query, [physicianId, projectId]);
    return rows[0];
  }

  static async findByPhysician(physicianId) {
    const query = `
      SELECT pdp.*,
             vp.project_code, vp.project_title, vp.description, vp.thumbnail,
             vp.validation_objective, vp.workspace_available_from,
             vp.workspace_available_until, vp.physician_access_expiry,
             dm.user_name as developer_name
      FROM physician_declined_projects pdp
      JOIN validation_projects vp ON pdp.project_id = vp.id
      JOIN developer_mst dm ON vp.developer_id = dm.id
      WHERE pdp.physician_id = ? AND pdp.is_active = 1
      ORDER BY pdp.declined_at DESC
    `;
    const [rows] = await pool.execute(query, [physicianId]);
    return rows;
  }

  static async revoke(physicianId, projectId) {
    const query = `
      UPDATE physician_declined_projects
      SET is_active = 0, updated_at = NOW()
      WHERE physician_id = ? AND project_id = ? AND is_active = 1
    `;
    const [result] = await pool.execute(query, [physicianId, projectId]);
    return result.affectedRows > 0;
  }

  static async getDeclinedProjectIds(physicianId) {
    const query = `
      SELECT project_id FROM physician_declined_projects
      WHERE physician_id = ? AND is_active = 1
    `;
    const [rows] = await pool.execute(query, [physicianId]);
    return rows.map(row => row.project_id);
  }
}

export default PhysicianDeclinedProject;
