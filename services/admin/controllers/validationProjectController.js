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
        SELECT vp.*, md.name as department_name, d.user_name as developer_name, d.user_email as developer_email
        FROM validation_projects vp
        LEFT JOIN medical_departments md ON vp.medical_department_id = md.id
        LEFT JOIN developer_mst d ON vp.developer_id = d.id
        WHERE 1=1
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

      let countQuery = 'SELECT COUNT(*) as total FROM validation_projects vp WHERE 1=1';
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
        `SELECT vp.*, md.name as department_name, d.user_name as developer_name, d.user_email as developer_email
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
          cases: casesWithForms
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
          message: 'Only pending_review projects can be approved'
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
}

export default AdminValidationProjectController;
