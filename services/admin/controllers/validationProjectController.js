import pool from '../../../config/database.js';

class AdminValidationProjectController {
  // ============================================
  // LIST PROJECTS (with status filtering)
  // ============================================
  static async listProjects(req, res, next) {
    const connection = await pool.getConnection();
    try {
      const { status, page = 1, limit = 20, search = '' } = req.query;
      const offset = (Number(page) - 1) * Number(limit);

      let query = `
        SELECT vp.*, md.name as department_name, md.physician_base_hourly_rate, d.user_name as developer_name, d.user_email as developer_email
        FROM validation_projects vp
        LEFT JOIN medical_departments md ON vp.medical_department_id = md.id
        LEFT JOIN developer_mst d ON vp.developer_id = d.id
        WHERE vp.status != 'draft'
      `;
      const params = [];

      if (status) {
        query += ' AND vp.status = ?';
        params.push(status);
      }

      if (search) {
        query += ` AND (vp.project_title LIKE ? OR vp.project_code LIKE ? OR vp.internal_reference LIKE ?)`;
        const searchPattern = `%${search}%`;
        params.push(searchPattern, searchPattern, searchPattern);
      }

      query += ' ORDER BY vp.created_at DESC LIMIT ? OFFSET ?';
      params.push(Number(limit), offset);

      const [projects] = await connection.query(query, params);

      let countQuery = 'SELECT COUNT(*) as total FROM validation_projects vp WHERE vp.status != \'draft\'';
      const countParams = [];
      if (status) {
        countQuery += ' AND vp.status = ?';
        countParams.push(status);
      }
      if (search) {
        countQuery += ` AND (vp.project_title LIKE ? OR vp.project_code LIKE ? OR vp.internal_reference LIKE ?)`;
        const searchPattern = `%${search}%`;
        countParams.push(searchPattern, searchPattern, searchPattern);
      }
      const [countResult] = await connection.execute(countQuery, countParams);

      res.status(200).json({
        success: true,
        data: {
          projects,
          pagination: {
            page: Number(page),
            limit: Number(limit),
            total: countResult[0].total,
            pages: Math.ceil(countResult[0].total / Number(limit))
          }
        }
      });
    } catch (error) {
      next(error);
    } finally {
      connection.release();
    }
  }

  // ============================================
  // GET PROJECT DETAILS (with all related data)
  // ============================================
  static async getProjectDetails(req, res, next) {
    const connection = await pool.getConnection();
    try {
      const { project_id } = req.params;

      // Get basic project info
      const [project] = await connection.execute(
        `SELECT vp.*, md.name as department_name, md.physician_base_hourly_rate, d.user_name as developer_name, d.user_email as developer_email
         FROM validation_projects vp
         LEFT JOIN medical_departments md ON vp.medical_department_id = md.id
         LEFT JOIN developer_mst d ON vp.developer_id = d.id
         WHERE vp.id = ?`,
        [project_id]
      );

      if (!project.length) {
        return res.status(404).json({
          success: false,
          message: 'Project not found'
        });
      }

      // Get volume settings
      const [volumeSettings] = await connection.execute(
        'SELECT * FROM project_volume_settings WHERE project_id = ?',
        [project_id]
      );

      // Get terms acceptance
      const [termsAcceptance] = await connection.execute(
        'SELECT * FROM project_terms_acceptance WHERE project_id = ?',
        [project_id]
      );

      // Get checklist
      const [checklist] = await connection.execute(
        'SELECT * FROM project_submission_checklist WHERE project_id = ? ORDER BY sort_order',
        [project_id]
      );

      // Get specializations
      const [specializations] = await connection.execute(
        `SELECT ps.*, mc.name as category_name
         FROM project_specializations ps
         LEFT JOIN medical_categories mc ON ps.medical_category_id = mc.id
         WHERE ps.project_id = ?`,
        [project_id]
      );

      // Get eligibility rules
      const [eligibilityRules] = await connection.execute(
        'SELECT * FROM project_eligibility_rules WHERE project_id = ?',
        [project_id]
      );

      // Get cases
      const [cases] = await connection.execute(
        'SELECT * FROM project_cases WHERE project_id = ? ORDER BY case_number',
        [project_id]
      );

      // Get case form mappings
      const [caseFormMappings] = await connection.execute(
        `SELECT pcfm.*, ft.title as form_title, ft.estimated_completion_time
         FROM project_case_form_mapping pcfm
         LEFT JOIN form_templates ft ON pcfm.form_template_id = ft.id
         WHERE pcfm.project_id = ?
         ORDER BY pcfm.case_id, pcfm.form_order`,
        [project_id]
      );

      const caseMap = {};
      caseFormMappings.forEach((mapping) => {
        if (!caseMap[mapping.case_id]) caseMap[mapping.case_id] = [];
        caseMap[mapping.case_id].push(mapping);
      });

      const casesWithForms = cases.map((c) => ({
        ...c,
        form_mappings: caseMap[c.id] || []
      }));

      // Get assigned physicians for this project
      const [physicians] = await connection.execute(
        `SELECT pp.*,
                p.id as physician_id, p.uuid, p.email, p.first_name, p.last_name,
                p.professional_title, p.primary_specialty, p.career_start_year,
                p.npi_number, p.identity_status, p.is_approved, p.status as physician_status,
                p.profile_photo_path, p.board_certified, p.ai_annotation_experience
         FROM project_physicians pp
         JOIN physicians p ON pp.physician_id = p.id
         WHERE pp.project_id = ? AND pp.record_status = 1
         ORDER BY pp.requested_at DESC`,
        [project_id]
      );

      const eligibility = {
        minimum_years_experience: null,
        minimum_platform_rating: null,
        state_licensing_requirement: null,
        required_certifications: null
      };
      eligibilityRules.forEach((rule) => {
        if (rule.rule_type === 'experience') eligibility.minimum_years_experience = rule.rule_value;
        if (rule.rule_type === 'rating') eligibility.minimum_platform_rating = rule.rule_value;
        if (rule.rule_type === 'license') eligibility.state_licensing_requirement = rule.rule_value;
        if (rule.rule_type === 'certification') eligibility.required_certifications = rule.rule_value;
      });

      res.status(200).json({
        success: true,
        data: {
          project: project[0],
          specializations,
          eligibility_rules: eligibilityRules,
          eligibility,
          volume_settings: volumeSettings[0] || null,
          terms_acceptance: termsAcceptance[0] || null,
          checklist,
          cases: casesWithForms,
          physicians
        }
      });
    } catch (error) {
      next(error);
    } finally {
      connection.release();
    }
  }

  // ============================================
  // GET PROJECT DETAILS BY URL SLUG
  // ============================================
  static async getProjectBySlug(req, res, next) {
    const connection = await pool.getConnection();
    try {
      const { url_slug } = req.params;

      // Get basic project info
      const [project] = await connection.execute(
        `SELECT vp.*, md.name as department_name, md.physician_base_hourly_rate, d.user_name as developer_name, d.user_email as developer_email
         FROM validation_projects vp
         LEFT JOIN medical_departments md ON vp.medical_department_id = md.id
         LEFT JOIN developer_mst d ON vp.developer_id = d.id
         WHERE vp.url_slug = ?`,
        [url_slug]
      );

      if (!project.length) {
        return res.status(404).json({
          success: false,
          message: 'Project not found'
        });
      }

      const projectId = project[0].id;

      // Get volume settings
      const [volumeSettings] = await connection.execute(
        'SELECT * FROM project_volume_settings WHERE project_id = ?',
        [projectId]
      );

      // Get terms acceptance
      const [termsAcceptance] = await connection.execute(
        'SELECT * FROM project_terms_acceptance WHERE project_id = ?',
        [projectId]
      );

      // Get checklist
      const [checklist] = await connection.execute(
        'SELECT * FROM project_submission_checklist WHERE project_id = ? ORDER BY sort_order',
        [projectId]
      );

      // Get specializations
      const [specializations] = await connection.execute(
        `SELECT ps.*, mc.name as category_name
         FROM project_specializations ps
         LEFT JOIN medical_categories mc ON ps.medical_category_id = mc.id
         WHERE ps.project_id = ?`,
        [projectId]
      );

      // Get eligibility rules
      const [eligibilityRules] = await connection.execute(
        'SELECT * FROM project_eligibility_rules WHERE project_id = ?',
        [projectId]
      );

      // Get cases
      const [cases] = await connection.execute(
        'SELECT * FROM project_cases WHERE project_id = ? ORDER BY case_number',
        [projectId]
      );

      // Get case form mappings
      const [caseFormMappings] = await connection.execute(
        `SELECT pcfm.*, ft.title as form_title, ft.estimated_completion_time
         FROM project_case_form_mapping pcfm
         LEFT JOIN form_templates ft ON pcfm.form_template_id = ft.id
         WHERE pcfm.project_id = ?
         ORDER BY pcfm.case_id, pcfm.form_order`,
        [projectId]
      );

      const caseMap = {};
      caseFormMappings.forEach((mapping) => {
        if (!caseMap[mapping.case_id]) caseMap[mapping.case_id] = [];
        caseMap[mapping.case_id].push(mapping);
      });

      const casesWithForms = cases.map((c) => ({
        ...c,
        form_mappings: caseMap[c.id] || []
      }));

      // Get assigned physicians for this project
      const [physicians] = await connection.execute(
        `SELECT pp.*,
                p.id as physician_id, p.uuid, p.email, p.first_name, p.last_name,
                p.professional_title, p.primary_specialty, p.career_start_year,
                p.npi_number, p.identity_status, p.is_approved, p.status as physician_status,
                p.profile_photo_path, p.board_certified, p.ai_annotation_experience
         FROM project_physicians pp
         JOIN physicians p ON pp.physician_id = p.id
         WHERE pp.project_id = ? AND pp.record_status = 1
         ORDER BY pp.requested_at DESC`,
        [projectId]
      );

      const eligibility = {
        minimum_years_experience: null,
        minimum_platform_rating: null,
        state_licensing_requirement: null,
        required_certifications: null
      };
      eligibilityRules.forEach((rule) => {
        if (rule.rule_type === 'experience') eligibility.minimum_years_experience = rule.rule_value;
        if (rule.rule_type === 'rating') eligibility.minimum_platform_rating = rule.rule_value;
        if (rule.rule_type === 'license') eligibility.state_licensing_requirement = rule.rule_value;
        if (rule.rule_type === 'certification') eligibility.required_certifications = rule.rule_value;
      });

      res.status(200).json({
        success: true,
        data: {
          project: project[0],
          specializations,
          eligibility_rules: eligibilityRules,
          eligibility,
          volume_settings: volumeSettings[0] || null,
          terms_acceptance: termsAcceptance[0] || null,
          checklist,
          cases: casesWithForms,
          physicians
        }
      });
    } catch (error) {
      next(error);
    } finally {
      connection.release();
    }
  }

  // ============================================
  // APPROVE PROJECT
  // ============================================
  static async approveProject(req, res, next) {
    const connection = await pool.getConnection();
    try {
      const { project_id } = req.params;
      const { notes } = req.body;

      await connection.beginTransaction();

      const [project] = await connection.execute(
        `SELECT vp.id, vp.status, vp.kasm_host_id, kh.status as host_status
         FROM validation_projects vp
         LEFT JOIN kasm_hosts kh ON vp.kasm_host_id = kh.id
         WHERE vp.id = ?`,
        [project_id]
      );

      if (!project.length) {
        await connection.rollback();
        return res.status(404).json({
          success: false,
          message: 'Project not found'
        });
      }

      if (project[0].status !== 'pending_review') {
        await connection.rollback();
        return res.status(400).json({
          success: false,
          message: 'Only pending_review projects can be approved'
        });
      }

      // Check if Kasm host is approved (required for projects using Kasm)
      if (project[0].kasm_host_id && project[0].host_status !== 'approved') {
        await connection.rollback();
        return res.status(409).json({
          success: false,
          message: 'Project Kasm host must be approved before the project can be approved'
        });
      }

      const now = new Date();
      await connection.execute(
        `UPDATE validation_projects
         SET status = 'published', published_at = ?, updated_at = ?
         WHERE id = ?`,
        [now, now, project_id]
      );

      // Update checklist item for admin approval
      await connection.execute(
        `INSERT INTO project_submission_checklist
          (project_id, checklist_item, is_completed, completed_at, sort_order)
         VALUES (?, 'Admin approval', 1, ?, 7)
         ON DUPLICATE KEY UPDATE
           checklist_item = VALUES(checklist_item),
           is_completed = VALUES(is_completed),
           completed_at = VALUES(completed_at)`,
        [project_id, now]
      );

      await connection.commit();

      res.status(200).json({
        success: true,
        message: 'Project approved successfully',
        data: {
          project_id,
          status: 'published',
          published_at: now
        }
      });
    } catch (error) {
      await connection.rollback();
      next(error);
    } finally {
      connection.release();
    }
  }

  // ============================================
  // REJECT PROJECT
  // ============================================
  static async rejectProject(req, res, next) {
    const connection = await pool.getConnection();
    try {
      const { project_id } = req.params;
      const { rejection_reason } = req.body;

      if (!rejection_reason) {
        return res.status(400).json({
          success: false,
          message: 'Rejection reason is required'
        });
      }

      await connection.beginTransaction();

      const [project] = await connection.execute(
        'SELECT id, status FROM validation_projects WHERE id = ?',
        [project_id]
      );

      if (!project.length) {
        await connection.rollback();
        return res.status(404).json({
          success: false,
          message: 'Project not found'
        });
      }

      if (project[0].status !== 'pending_review') {
        await connection.rollback();
        return res.status(400).json({
          success: false,
          message: 'Only pending_review projects can be rejected'
        });
      }

      const now = new Date();
      await connection.execute(
        `UPDATE validation_projects
         SET status = 'rejected', rejection_reason = ?, updated_at = ?
         WHERE id = ?`,
        [rejection_reason, now, project_id]
      );

      await connection.commit();

      res.status(200).json({
        success: true,
        message: 'Project rejected successfully',
        data: {
          project_id,
          status: 'rejected',
          rejection_reason
        }
      });
    } catch (error) {
      await connection.rollback();
      next(error);
    } finally {
      connection.release();
    }
  }

  // ============================================
  // ARCHIVE PROJECT
  // ============================================
  static async archiveProject(req, res, next) {
    const connection = await pool.getConnection();
    try {
      const { project_id } = req.params;

      await connection.beginTransaction();

      const [project] = await connection.execute(
        'SELECT id, status FROM validation_projects WHERE id = ?',
        [project_id]
      );

      if (!project.length) {
        await connection.rollback();
        return res.status(404).json({
          success: false,
          message: 'Project not found'
        });
      }

      const now = new Date();
      await connection.execute(
        `UPDATE validation_projects
         SET status = 'archived', updated_at = ?
         WHERE id = ?`,
        [now, project_id]
      );

      await connection.commit();

      res.status(200).json({
        success: true,
        message: 'Project archived successfully',
        data: {
          project_id,
          status: 'archived'
        }
      });
    } catch (error) {
      await connection.rollback();
      next(error);
    } finally {
      connection.release();
    }
  }

  // ============================================
  // DELETE PROJECT (Super Admin Only)
  // ============================================
  static async deleteProject(req, res, next) {
    const connection = await pool.getConnection();
    try {
      const adminId = req.user.id;
      const { project_id } = req.params;

      // Check if admin is Super Admin (role_id = 1)
      const [adminRole] = await connection.execute(
        `SELECT ara.role_id, ar.name as role_name, ar.is_system
         FROM admin_role_assignments ara
         JOIN admin_roles ar ON ara.role_id = ar.id
         WHERE ara.admin_id = ? AND ara.status = 1
         ORDER BY ara.assigned_at DESC
         LIMIT 1`,
        [adminId]
      );

      if (!adminRole.length) {
        return res.status(403).json({
          success: false,
          message: 'No active role found for this admin'
        });
      }

      if (adminRole[0].role_id !== 1) {
        return res.status(403).json({
          success: false,
          message: 'Only Super Admin can delete projects'
        });
      }

      await connection.beginTransaction();

      // Get project details including developer_id and kasm_host_id
      const [project] = await connection.execute(
        'SELECT id, developer_id, kasm_host_id, status FROM validation_projects WHERE id = ?',
        [project_id]
      );

      if (!project.length) {
        await connection.rollback();
        return res.status(404).json({
          success: false,
          message: 'Project not found'
        });
      }

      const projectData = project[0];
      const developerId = projectData.developer_id;
      const kasmHostId = projectData.kasm_host_id;

      // Delete from project_physicians (no cascade - manual delete)
      await connection.execute(
        'DELETE FROM project_physicians WHERE project_id = ?',
        [project_id]
      );

      // Delete from validation_projects (cascades to all related tables)
      await connection.execute(
        'DELETE FROM validation_projects WHERE id = ?',
        [project_id]
      );

      // Check if developer has other projects with the same kasm_host_id
      // If no other projects, delete the kasm_host
      let kasmHostDeleted = false;
      if (kasmHostId) {
        const [otherProjects] = await connection.execute(
          `SELECT COUNT(*) as count FROM validation_projects
           WHERE developer_id = ? AND kasm_host_id = ? AND id != ?`,
          [developerId, kasmHostId, project_id]
        );

        if (otherProjects[0].count === 0) {
          // This is the last project using this kasm_host, delete it
          await connection.execute(
            'DELETE FROM kasm_hosts WHERE id = ?',
            [kasmHostId]
          );
          kasmHostDeleted = true;
        }
      }

      await connection.commit();

      res.status(200).json({
        success: true,
        message: 'Project deleted successfully',
        data: {
          project_id,
          kasm_host_deleted: kasmHostDeleted
        }
      });
    } catch (error) {
      await connection.rollback();
      next(error);
    } finally {
      connection.release();
    }
  }
}

export default AdminValidationProjectController;
