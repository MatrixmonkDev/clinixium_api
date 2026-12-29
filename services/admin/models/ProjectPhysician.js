import pool from '../../../config/database.js';

class ProjectPhysician {
  /**
   * Request access to a project
   * Only allows request if physician's medical_department_id matches project's medical_department_id
   */
  static async requestAccess(projectId, physicianId) {
    const connection = await pool.getConnection();
    try {
      await connection.beginTransaction();

      // Check if physician's medical_department_id matches project's medical_department_id
      const [deptCheck] = await connection.execute(
        `SELECT vp.medical_department_id as project_dept_id, pd.medical_department_id as physician_dept_id
         FROM validation_projects vp
         JOIN physician_departments pd ON pd.physician_id = ? AND pd.status = 1
         WHERE vp.id = ? AND vp.medical_department_id = pd.medical_department_id
         LIMIT 1`,
        [physicianId, projectId]
      );

      if (deptCheck.length === 0) {
        await connection.rollback();
        return { success: false, error: 'medical_department_mismatch' };
      }

      // Check if a request already exists
      const [existing] = await connection.execute(
        `SELECT id, status FROM project_physicians
         WHERE project_id = ? AND physician_id = ? AND record_status = 1`,
        [projectId, physicianId]
      );

      if (existing.length > 0) {
        const existingStatus = existing[0].status;
        // If already requested or approved, return current state (idempotent)
        if (existingStatus === 'requested' || existingStatus === 'approved') {
          await connection.commit();
          return { existing: true, status: existingStatus, id: existing[0].id };
        }
        // If rejected or revoked, return error
        await connection.commit();
        return { existing: true, status: existingStatus, error: true };
      }

      // Create new request
      const [result] = await connection.execute(
        `INSERT INTO project_physicians
         (project_id, physician_id, status, requested_at, created_at, updated_at, record_status)
         VALUES (?, ?, 'requested', NOW(), NOW(), NOW(), 1)`,
        [projectId, physicianId]
      );

      await connection.commit();

      return { existing: false, status: 'requested', id: result.insertId };
    } catch (error) {
      await connection.rollback();
      throw error;
    } finally {
      connection.release();
    }
  }

  /**
   * Get physician's access status for a project
   */
  static async getAccessStatus(projectId, physicianId) {
    const [rows] = await pool.execute(
      `SELECT pp.*, p.first_name, p.last_name, p.email
       FROM project_physicians pp
       JOIN physicians p ON pp.physician_id = p.id
       WHERE pp.project_id = ? AND pp.physician_id = ? AND pp.record_status = 1`,
      [projectId, physicianId]
    );
    return rows.length > 0 ? rows[0] : null;
  }

  /**
   * List physicians for a project with full document data
   */
  static async listByProject(projectId, status = null) {
    let query = `
      SELECT pp.*,
             p.id as physician_id, p.uuid, p.email, p.first_name, p.last_name,
             p.professional_title, p.career_start_year,
             p.npi_number, p.identity_status, p.is_approved, p.status as physician_status,
             p.profile_photo_path, p.board_certified,
             dm.user_name as developer_name
      FROM project_physicians pp
      JOIN physicians p ON pp.physician_id = p.id
      JOIN validation_projects vp ON pp.project_id = vp.id
      JOIN developer_mst dm ON vp.developer_id = dm.id
      WHERE pp.project_id = ? AND pp.record_status = 1
    `;
    const params = [projectId];

    if (status) {
      query += ' AND pp.status = ?';
      params.push(status);
    }

    query += ' ORDER BY pp.requested_at DESC';

    const [rows] = await pool.execute(query, params);

    // Fetch additional data for each physician
    for (const row of rows) {
      const physicianId = row.physician_id;

      // Get primary specialty from physician_departments (is_primary = 1)
      const [primarySpecialty] = await pool.execute(
        `SELECT md.name as department_name
         FROM physician_departments pd
         LEFT JOIN medical_departments md ON pd.medical_department_id = md.id
         WHERE pd.physician_id = ? AND pd.is_primary = 1 AND pd.status = 1
         LIMIT 1`,
        [physicianId]
      );

      // Get AI annotation experience from physician_ai_experiences
      const [aiExp] = await pool.execute(
        `SELECT ae.name as experience_name
         FROM physician_ai_experiences pae
         LEFT JOIN ai_annotation_experiences ae ON pae.ai_annotation_experience_id = ae.id
         WHERE pae.physician_id = ? AND pae.status = 1
         LIMIT 1`,
        [physicianId]
      );

      // Get compliance documents
      const [complianceDocs] = await pool.execute(
        `SELECT pcd.*, dt.name as doc_name, dt.description as doc_description, dt.category,
                uu.url as signature_url, uu.file_name as signature_file_name
         FROM physician_compliance_documents pcd
         LEFT JOIN doc_types dt ON pcd.doc_type_id = dt.id
         LEFT JOIN user_uploads uu ON pcd.signature_upload_id = uu.id
         WHERE pcd.physician_id = ? AND pcd.status = 1`,
        [physicianId]
      );

      // Get medical categories
      const [categories] = await pool.execute(
        `SELECT pc.*, mc.name as category_name
         FROM physician_categories pc
         LEFT JOIN medical_categories mc ON pc.medical_category_id = mc.id
         WHERE pc.physician_id = ? AND pc.status = 1`,
        [physicianId]
      );

      // Get medical departments
      const [departments] = await pool.execute(
        `SELECT pd.*, md.name as department_name
         FROM physician_departments pd
         LEFT JOIN medical_departments md ON pd.medical_department_id = md.id
         WHERE pd.physician_id = ? AND pd.status = 1`,
        [physicianId]
      );

      // Get all document uploads
      const [uploads] = await pool.execute(
        `SELECT uu.*, dt.name as doc_name, dt.description as doc_description, dt.category
         FROM user_uploads uu
         LEFT JOIN doc_types dt ON uu.doc_type_id = dt.id
         WHERE uu.user_id = ? AND uu.user_type = 'P' AND uu.status = 1`,
        [physicianId]
      );

      row.primary_specialty = primarySpecialty[0]?.department_name || null;
      row.ai_annotation_experience = aiExp[0]?.experience_name || null;
      row.compliance_documents = complianceDocs;
      row.categories = categories;
      row.departments = departments;
      row.documents = uploads;
    }

    return rows;
  }

  /**
   * List physicians for a project with SANITIZED data (for developers)
   * Returns only professional information, no personal identifiers
   */
  static async listByProjectSanitized(projectId, status = null) {
    let query = `
      SELECT pp.*,
             p.id as physician_id, p.uuid,
             p.anonymous_name,
             p.professional_title, p.career_start_year,
             p.board_certified,
             p.is_approved, p.status as physician_status
      FROM project_physicians pp
      JOIN physicians p ON pp.physician_id = p.id
      WHERE pp.project_id = ? AND pp.record_status = 1
    `;
    const params = [projectId];

    if (status) {
      query += ' AND pp.status = ?';
      params.push(status);
    }

    query += ' ORDER BY pp.requested_at DESC';

    const [rows] = await pool.execute(query, params);

    // Fetch professional data for each physician (sanitized only)
    for (const row of rows) {
      const physicianId = row.physician_id;

      // Get primary specialty from physician_departments (is_primary = 1)
      const [primarySpecialty] = await pool.execute(
        `SELECT md.name as department_name
         FROM physician_departments pd
         LEFT JOIN medical_departments md ON pd.medical_department_id = md.id
         WHERE pd.physician_id = ? AND pd.is_primary = 1 AND pd.status = 1
         LIMIT 1`,
        [physicianId]
      );

      // Get medical departments (for specialty info)
      const [departments] = await pool.execute(
        `SELECT pd.*, md.name as department_name
         FROM physician_departments pd
         LEFT JOIN medical_departments md ON pd.medical_department_id = md.id
         WHERE pd.physician_id = ? AND pd.status = 1`,
        [physicianId]
      );

      // Get medical categories (for sub-specialty and sub-sub-specialty info)
      const [categories] = await pool.execute(
        `SELECT pc.*, mc.name as category_name, mc.parent_id
         FROM physician_categories pc
         LEFT JOIN medical_categories mc ON pc.medical_category_id = mc.id
         WHERE pc.physician_id = ? AND pc.status = 1`,
        [physicianId]
      );

      // Get country name from country_codes
      const [country] = await pool.execute(
        `SELECT cc.name as country_name, cc.code as country_code
         FROM country_codes cc
         WHERE cc.id = (SELECT country_code_id FROM physicians WHERE id = ?)`,
        [physicianId]
      );

      // Get AI annotation experience
      const [aiExp] = await pool.execute(
        `SELECT ae.name as experience_name, ae.description as experience_description
         FROM physician_ai_experiences pae
         LEFT JOIN ai_annotation_experiences ae ON pae.ai_annotation_experience_id = ae.id
         WHERE pae.physician_id = ? AND pae.status = 1
         LIMIT 1`,
        [physicianId]
      );

      row.primary_specialty = primarySpecialty[0]?.department_name || null;
      row.departments = departments;
      row.categories = categories;
      row.country_name = country[0]?.country_name || null;
      row.country_code = country[0]?.country_code || null;
      row.ai_annotation_experience = aiExp[0]?.experience_name || null;
      row.ai_annotation_experience_description = aiExp[0]?.experience_description || null;
    }

    return rows;
  }

  /**
   * List projects for a physician
   * Shows all projects where physician's medical_department_id matches project's medical_department_id
   * Does NOT require physician to have requested access (shows all available projects)
   */
  static async listByPhysician(physicianId, status = null) {
    let query = `
      SELECT vp.id as project_id, vp.project_code, vp.project_title, vp.url_slug, vp.description, vp.thumbnail,
             vp.validation_objective, vp.workspace_available_from,
             vp.workspace_available_until, vp.physician_access_expiry, vp.status as project_status,
             vp.use_kasm,
             md.physician_base_hourly_rate, md.base_hourly_rate as developer_department_rate,
             dm.user_name as developer_name,
             pp.status as access_status, pp.requested_at, pp.reviewed_at
      FROM validation_projects vp
      JOIN developer_mst dm ON vp.developer_id = dm.id
      JOIN physician_departments pd ON pd.physician_id = ? AND pd.status = 1
      LEFT JOIN medical_departments md ON vp.medical_department_id = md.id
      LEFT JOIN project_physicians pp ON pp.project_id = vp.id AND pp.physician_id = ? AND pp.record_status = 1
      WHERE vp.medical_department_id = pd.medical_department_id
        AND vp.status = 'published'
    `;
    const params = [physicianId, physicianId];

    if (status) {
      query += ' AND pp.status = ?';
      params.push(status);
    }

    query += ' ORDER BY vp.created_at DESC';

    const [rows] = await pool.execute(query, params);
    return rows;
  }

  /**
   * Approve a physician request (with cap check)
   */
  static async approve(projectId, physicianId, reviewedBy, reviewerUserType = 'admin') {
    const connection = await pool.getConnection();
    try {
      await connection.beginTransaction();

      // Get project physician count cap
      const [project] = await connection.execute(
        `SELECT id, physician_count FROM validation_projects
         WHERE id = ? FOR UPDATE`,
        [projectId]
      );

      if (!project.length) {
        await connection.rollback();
        return { success: false, error: 'Project not found' };
      }

      const physicianCount = Number(project[0].physician_count || 0);

      // Count currently approved physicians
      const [countResult] = await connection.execute(
        `SELECT COUNT(*) as count FROM project_physicians
         WHERE project_id = ? AND status = 'approved' AND record_status = 1`,
        [projectId]
      );

      const currentCount = Number(countResult[0].count || 0);

      // Check cap
      if (currentCount >= physicianCount) {
        await connection.rollback();
        return { success: false, error: 'Physician cap reached' };
      }

      // Approve the request with new reviewer columns
      const [result] = await connection.execute(
        `UPDATE project_physicians
         SET status = 'approved',
             reviewed_by = ?,
             reviewed_by_user_type = ?,
             reviewed_by_user_id = ?,
             reviewed_at = NOW(),
             updated_at = NOW()
         WHERE project_id = ? AND physician_id = ? AND record_status = 1`,
        [reviewedBy, reviewerUserType, reviewedBy, projectId, physicianId]
      );

      // Auto-create physician_case_assignments for all cases in the project
      const [cases] = await connection.execute(
        `SELECT id FROM project_cases WHERE project_id = ?`,
        [projectId]
      );

      for (const caseRow of cases) {
        const { v4: uuidv4 } = await import('uuid');
        const assignment_uuid = uuidv4();

        await connection.execute(
          `INSERT INTO physician_case_assignments
           (assignment_uuid, project_id, case_id, physician_id, status, assigned_at, created_at, updated_at, is_active)
           VALUES (?, ?, ?, ?, 'assigned', NOW(), NOW(), NOW(), 1)`,
          [assignment_uuid, projectId, caseRow.id, physicianId]
        );

        // Increment total_assigned_count in project_cases
        await connection.execute(
          `UPDATE project_cases SET total_assigned_count = total_assigned_count + 1 WHERE id = ?`,
          [caseRow.id]
        );
      }

      await connection.commit();

      return { success: true, affectedRows: result.affectedRows };
    } catch (error) {
      await connection.rollback();
      throw error;
    } finally {
      connection.release();
    }
  }

  /**
   * Reject a physician request
   */
  static async reject(projectId, physicianId, reviewedBy, reviewerUserType = 'admin') {
    const [result] = await pool.execute(
      `UPDATE project_physicians
       SET status = 'rejected',
           reason = ?,
           reviewed_by = ?,
           reviewed_by_user_type = ?,
           reviewed_by_user_id = ?,
           reviewed_at = NOW(),
           updated_at = NOW()
       WHERE project_id = ? AND physician_id = ? AND record_status = 1`,
      [reason, reviewedBy, reviewerUserType, reviewedBy, projectId, physicianId]
    );
    return result.affectedRows > 0;
  }

  /**
   * Revoke a physician's access (triggers rotation request)
   */
  static async revoke(projectId, physicianId, reviewedBy, reviewerUserType = 'admin', reason = null) {
    const connection = await pool.getConnection();
    try {
      await connection.beginTransaction();

      // Revoke the access
      const [result] = await connection.execute(
        `UPDATE project_physicians
         SET status = 'revoked',
             reason = ?,
             reviewed_by = ?,
             reviewed_by_user_type = ?,
             reviewed_by_user_id = ?,
             reviewed_at = NOW(),
             updated_at = NOW()
         WHERE project_id = ? AND physician_id = ? AND record_status = 1`,
        [reason, reviewedBy, reviewerUserType, reviewedBy, projectId, physicianId]
      );

      // Set rotation flag on project
      await connection.execute(
        `UPDATE validation_projects
         SET kasm_rotation_requested_at = NOW(),
             updated_at = NOW()
         WHERE id = ?`,
        [projectId]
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
   * Soft delete an entry
   */
  static async softDelete(id) {
    const [result] = await pool.execute(
      `UPDATE project_physicians
       SET record_status = 0, updated_at = NOW()
       WHERE id = ?`,
      [id]
    );
    return result.affectedRows > 0;
  }
}

export default ProjectPhysician;
