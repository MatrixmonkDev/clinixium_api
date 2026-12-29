import pool from '../../../config/database.js';
import { v4 as uuidv4 } from 'uuid';

class PhysicianCaseAssignment {
  static async create(data) {
    const {
      project_id,
      case_id,
      physician_id,
      status = 'assigned',
    } = data;

    const assignment_uuid = uuidv4();

    const query = `
      INSERT INTO physician_case_assignments (
        assignment_uuid, project_id, case_id, physician_id, status,
        assigned_at, created_at, updated_at, is_active
      ) VALUES (?, ?, ?, ?, ?, NOW(), NOW(), NOW(), 1)
    `;

    const [result] = await pool.execute(query, [
      assignment_uuid,
      project_id,
      case_id,
      physician_id,
      status,
    ]);

    // Increment total_assigned_count in project_cases
    await pool.execute(
      'UPDATE project_cases SET total_assigned_count = total_assigned_count + 1 WHERE id = ?',
      [case_id]
    );

    return result.insertId;
  }

  static async findById(id) {
    const query = 'SELECT * FROM physician_case_assignments WHERE id = ? AND is_active = 1';
    const [rows] = await pool.execute(query, [id]);
    return rows[0];
  }

  static async findByUuid(uuid) {
    const query = 'SELECT * FROM physician_case_assignments WHERE assignment_uuid = ? AND is_active = 1';
    const [rows] = await pool.execute(query, [uuid]);
    return rows[0];
  }

  static async findByPhysicianAndCase(physicianId, caseId) {
    const query = `
      SELECT * FROM physician_case_assignments
      WHERE physician_id = ? AND case_id = ? AND is_active = 1
    `;
    const [rows] = await pool.execute(query, [physicianId, caseId]);
    return rows[0];
  }

  static async findByPhysicianAndProject(physicianId, projectId) {
    const query = `
      SELECT
        pca.*,
        pc.case_code,
        pc.case_number,
        pc.total_assigned_count,
        pc.total_completed_count
      FROM physician_case_assignments pca
      JOIN project_cases pc ON pca.case_id = pc.id
      WHERE pca.physician_id = ?
        AND pca.project_id = ?
        AND pca.is_active = 1
      ORDER BY pc.sort_order ASC, pca.assigned_at ASC
    `;
    const [rows] = await pool.execute(query, [physicianId, projectId]);
    return rows;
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

    fields.push('updated_at = NOW()');
    values.push(id);

    const query = `UPDATE physician_case_assignments SET ${fields.join(', ')} WHERE id = ?`;
    await pool.execute(query, values);
  }

  static async updateStatus(id, status, additionalData = {}) {
    const fields = ['status = ?', 'updated_at = NOW()'];
    const values = [status];

    // Add timestamp based on status
    if (status === 'in_progress') {
      fields.push('started_at = NOW()');
    } else if (status === 'submitted') {
      fields.push('submitted_at = NOW()');
    } else if (status === 'completed') {
      fields.push('completed_at = NOW()');
      fields.push('reviewed_at = NOW()');
    } else if (status === 'under_review') {
      fields.push('reviewed_at = NOW()');
    }

    // Add additional data if provided
    for (const [key, value] of Object.entries(additionalData)) {
      if (value !== undefined) {
        fields.push(`${key} = ?`);
        values.push(value);
      }
    }

    values.push(id);

    const query = `UPDATE physician_case_assignments SET ${fields.join(', ')} WHERE id = ?`;
    await pool.execute(query, values);

    // If completed, increment total_completed_count in project_cases
    if (status === 'completed') {
      const assignment = await this.findById(id);
      if (assignment) {
        await pool.execute(
          'UPDATE project_cases SET total_completed_count = total_completed_count + 1 WHERE id = ?',
          [assignment.case_id]
        );
      }
    }
  }

  static async delete(id) {
    const query = 'UPDATE physician_case_assignments SET is_active = 0 WHERE id = ?';
    await pool.execute(query, [id]);
  }

  static async getCompletionStats(physicianId, projectId) {
    const query = `
      SELECT
        COUNT(*) as total_cases,
        SUM(CASE WHEN status = 'completed' THEN 1 ELSE 0 END) as completed_cases,
        SUM(CASE WHEN status = 'submitted' THEN 1 ELSE 0 END) as submitted_cases,
        SUM(CASE WHEN status = 'in_progress' THEN 1 ELSE 0 END) as in_progress_cases,
        SUM(CASE WHEN status = 'under_review' THEN 1 ELSE 0 END) as under_review_cases,
        SUM(CASE WHEN status = 'assigned' THEN 1 ELSE 0 END) as assigned_cases
      FROM physician_case_assignments
      WHERE physician_id = ?
        AND project_id = ?
        AND is_active = 1
    `;
    const [rows] = await pool.execute(query, [physicianId, projectId]);
    return rows[0];
  }

  static async areAllCasesApproved(physicianId, projectId) {
    const query = `
      SELECT
        COUNT(*) as total_cases,
        SUM(CASE WHEN status = 'completed' THEN 1 ELSE 0 END) as approved_cases
      FROM physician_case_assignments
      WHERE physician_id = ?
        AND project_id = ?
        AND is_active = 1
    `;
    const [rows] = await pool.execute(query, [physicianId, projectId]);
    const stats = rows[0];

    return {
      all_approved: Number(stats.total_cases) > 0 && Number(stats.total_cases) === Number(stats.approved_cases),
      total_cases: Number(stats.total_cases),
      approved_cases: Number(stats.approved_cases),
    };
  }
}

export default PhysicianCaseAssignment;
