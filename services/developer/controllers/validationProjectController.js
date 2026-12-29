import pool from '../../../config/database.js';
import { nanoid } from 'nanoid';
import { parseCastUrl } from '../../../utils/kasmLink.js';
import KasmHost from '../../admin/models/KasmHost.js';
import WorkspaceAccessLog from '../../admin/models/WorkspaceAccessLog.js';

class ValidationProjectController {
  static async recalculateBudget(connection, projectId) {
    const [rows] = await connection.execute(
      `SELECT vp.developer_hourly_rate, vp.base_hourly_rate, vp.physician_count,
              md.physician_base_hourly_rate,
              pvs.hours_per_physician
       FROM validation_projects vp
       LEFT JOIN medical_departments md ON vp.medical_department_id = md.id
       LEFT JOIN project_volume_settings pvs ON pvs.project_id = vp.id
       WHERE vp.id = ?`,
      [projectId]
    );
    if (!rows.length) return null;

    const developerRate = Number(rows[0].developer_hourly_rate || rows[0].base_hourly_rate || 0);
    const physicianRate = Number(rows[0].physician_base_hourly_rate || 0);
    const physicianCount = Number(rows[0].physician_count || 0);
    const hoursPerPhysician = Number(rows[0].hours_per_physician || 0);
    const reservedHours = hoursPerPhysician * physicianCount;

    // Physician compensation MUST be based on physician rate from department
    // If physician rate is not set, compensation is 0 (requires department admin to set physician rate)
    const physicianCompensation = physicianRate > 0 ? physicianRate * reservedHours : 0;

    // Total cost is what developer pays (developer rate * hours)
    const totalEstimatedCost = developerRate * reservedHours;

    await connection.execute(
      `UPDATE validation_projects SET
        reserved_hours = ?,
        physician_compensation = ?,
        total_estimated_cost = ?
       WHERE id = ?`,
      [reservedHours, physicianCompensation, totalEstimatedCost, projectId]
    );

    return {
      reserved_hours: reservedHours,
      physician_compensation: physicianCompensation,
      total_estimated_cost: totalEstimatedCost,
      physician_rate_set: physicianRate > 0,
      warning: physicianRate <= 0 ? 'Physician hourly rate not set in department. Physician compensation will be 0 until rate is configured.' : null
    };
  }

  // Uses form_templates.estimated_completion_time (minutes) after case-form mapping
  static async applyFormEstimatedWorkload(connection, projectId) {
    const [mappings] = await connection.execute(
      `SELECT pcfm.case_id, ft.id as form_template_id, ft.estimated_completion_time
       FROM project_case_form_mapping pcfm
       INNER JOIN form_templates ft ON ft.id = pcfm.form_template_id
       WHERE pcfm.project_id = ?`,
      [projectId]
    );

    if (!mappings.length) return null;

    const minutesByCase = {};
    let formMinutesSum = 0;
    for (const m of mappings) {
      const mins = Number(m.estimated_completion_time || 0);
      formMinutesSum += mins;
      minutesByCase[m.case_id] = (minutesByCase[m.case_id] || 0) + mins;
    }

    const mappedCases = Object.keys(minutesByCase).length;
    const avgMinutesPerCase = mappedCases
      ? Object.values(minutesByCase).reduce((sum, n) => sum + n, 0) / mappedCases
      : 0;
    const avgMinutesPerForm = mappings.length ? formMinutesSum / mappings.length : 0;

    const [proj] = await connection.execute(
      `SELECT vp.physician_count, pvs.total_cases
       FROM validation_projects vp
       LEFT JOIN project_volume_settings pvs ON pvs.project_id = vp.id
       WHERE vp.id = ?`,
      [projectId]
    );

    const physicianCount = Number(proj[0]?.physician_count || 0);
    const totalCases = Number(proj[0]?.total_cases || mappedCases);
    if (!physicianCount || !totalCases) return null;

    // Weighted approach: Calculate based on actual total form time
    const totalFormMinutes = formMinutesSum; // Sum of all form times across all cases
    
    // Add 10% buffer for overhead (switching between forms, breaks, etc.)
    const BUFFER_PERCENT = 0.10;
    const bufferedMinutes = totalFormMinutes * (1 + BUFFER_PERCENT);
    const bufferedHours = bufferedMinutes / 60;
    
    // Calculate hours per physician (with buffer)
    const hoursPerPhysician = Math.round((bufferedHours / physicianCount) * 100) / 100;
    
    // Calculate forms per hour (weighted by actual distribution)
    const formsPerHour = avgMinutesPerForm > 0
      ? Math.round((60 / avgMinutesPerForm) * 100) / 100
      : 0;
    
    // Calculate max forms per physician
    const maxFormsPerPhysician = hoursPerPhysician * formsPerHour;

    await connection.execute(
      `UPDATE project_volume_settings SET
         hours_per_physician = ?,
         forms_per_hour = ?,
         max_forms_per_physician = ?
       WHERE project_id = ?`,
      [hoursPerPhysician, formsPerHour, Math.floor(maxFormsPerPhysician), projectId]
    );

    return {
      estimated_completion_time_minutes: avgMinutesPerForm,
      estimated_minutes_per_case: Math.round(avgMinutesPerCase * 100) / 100,
      total_form_minutes: totalFormMinutes,
      buffered_minutes: bufferedMinutes,
      buffer_percent: BUFFER_PERCENT * 100,
      total_work_minutes: bufferedMinutes,
      hours_per_physician: hoursPerPhysician,
      forms_per_hour: formsPerHour,
      max_forms_per_physician: Math.floor(maxFormsPerPhysician)
    };
  }

  static async upsertChecklist(connection, projectId, sortOrder, item, completed, now) {
    await connection.execute(
      `INSERT INTO project_submission_checklist
        (project_id, checklist_item, is_completed, completed_at, sort_order)
       VALUES (?, ?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE
         checklist_item = VALUES(checklist_item),
         is_completed = VALUES(is_completed),
         completed_at = VALUES(completed_at)`,
      [projectId, item, completed ? 1 : 0, completed ? now : null, sortOrder]
    );
  }

  static async generateUrlSlug(projectTitle) {
    // Generate URL-friendly slug from project title
    let slug = (projectTitle || '')
      .toLowerCase()
      .trim()
      .replace(/[^a-z0-9\s-]/g, '') // Remove special characters
      .replace(/\s+/g, '-') // Replace spaces with hyphens
      .replace(/-+/g, '-') // Replace multiple hyphens with single hyphen
      .substring(0, 200); // Limit to 200 characters

    return slug || 'project';
  }

  static async syncProjectCases(connection, projectId, totalCases, projectTitle, now) {
    // Generate prefix from project title (uppercase, alphanumeric only)
    const cleanTitle = (projectTitle || 'CASE')
      .toUpperCase()
      .replace(/[^A-Z0-9]/g, '')
      .substring(0, 10); // Limit to 10 characters
    
    const casePrefix = cleanTitle || 'CASE';
    
    const [existing] = await connection.execute(
      'SELECT id, case_number, case_code FROM project_cases WHERE project_id = ? ORDER BY case_number',
      [projectId]
    );

    const currentCount = existing.length;
    const target = Number(totalCases) || 0;

    if (target < currentCount) {
      const toRemove = existing.slice(target).map((c) => c.id);
      if (toRemove.length) {
        const placeholders = toRemove.map(() => '?').join(',');
        await connection.execute(
          `DELETE FROM project_cases WHERE id IN (${placeholders})`,
          toRemove
        );
      }
    } else if (target > currentCount) {
      for (let i = currentCount + 1; i <= target; i++) {
        // Generate unique case code with random number
        let caseCode;
        let isUnique = false;
        let attempts = 0;
        
        while (!isUnique && attempts < 10) {
          const randomNum = Math.floor(Math.random() * 90000) + 10000; // 5-digit random number (10000-99999)
          caseCode = `${casePrefix}-${randomNum}`;
          
          // Check if this case_code already exists for this project
          const [existingCode] = await connection.execute(
            'SELECT id FROM project_cases WHERE project_id = ? AND case_code = ?',
            [projectId, caseCode]
          );
          
          if (!existingCode.length) {
            isUnique = true;
          }
          attempts++;
        }
        
        // Fallback to sequential if random generation fails
        if (!isUnique) {
          caseCode = `${casePrefix}-${String(i).padStart(6, '0')}`;
        }
        
        await connection.execute(
          `INSERT INTO project_cases (project_id, case_code, case_number, total_assigned_count, total_completed_count, sort_order, created_at, updated_at)
           VALUES (?, ?, ?, 0, 0, ?, NOW(), NOW())`,
          [projectId, caseCode, i, i]
        );
      }
    }
  }

  static async insertSpecializations(connection, projectId, specializations, now) {
    await connection.execute('DELETE FROM project_specializations WHERE project_id = ?', [projectId]);
    if (!Array.isArray(specializations) || !specializations.length) return;

    for (const spec of specializations) {
      const categoryId = spec.category_id || spec.medical_category_id;
      if (!categoryId) continue;
      await connection.execute(
        `INSERT INTO project_specializations (project_id, medical_category_id, physician_count, created_at)
         VALUES (?, ?, ?, ?)`,
        [projectId, categoryId, spec.physician_count || 1, now]
      );
    }
  }

  // ============================================
  // STEP 1: SETUP
  // ============================================
  static async saveStep1Setup(req, res, next) {
    const connection = await pool.getConnection();
    try {
      const developerId = req.user.id;
      const {
        project_id,
        project_title,
        internal_reference,
        description,
        thumbnail,
        validation_objective,
        physician_instructions,
        start_date,
        deadline,
        priority,
        medical_department_id,
        specializations,
        developer_hourly_rate,
        is_draft = true
      } = req.body;

      if (!project_title || !medical_department_id) {
        return res.status(400).json({
          success: false,
          message: 'Project title and medical department (category) are required'
        });
      }

      if (!is_draft) {
        if (!validation_objective || !physician_instructions || !start_date || !deadline) {
          return res.status(400).json({
            success: false,
            message: 'Validation objective, physician instructions, start date and deadline are required'
          });
        }
      }

      await connection.beginTransaction();

      const [departmentData] = await connection.execute(
        'SELECT id, name, base_hourly_rate FROM medical_departments WHERE id = ? AND is_active = 1',
        [medical_department_id]
      );

      if (!departmentData.length) {
        await connection.rollback();
        return res.status(400).json({
          success: false,
          message: 'Invalid medical department'
        });
      }

      const baseHourlyRate = Number(departmentData[0].base_hourly_rate || 100);
      const hourlyRate = developer_hourly_rate != null ? Number(developer_hourly_rate) : baseHourlyRate;

      if (hourlyRate < baseHourlyRate) {
        await connection.rollback();
        return res.status(400).json({
          success: false,
          message: `Physician hourly rate cannot be lower than department base rate (${baseHourlyRate})`
        });
      }

      const now = new Date();

      // Generate URL slug from project title
      const urlSlug = await ValidationProjectController.generateUrlSlug(project_title);

      let projectId = project_id;
      let projectCode = null;

      // Check if updating existing project or creating new
      if (project_id) {
        // Verify project exists and belongs to this developer
        const [existingProject] = await connection.execute(
          'SELECT id, project_code, status FROM validation_projects WHERE id = ? AND developer_id = ?',
          [project_id, developerId]
        );

        if (!existingProject.length) {
          await connection.rollback();
          return res.status(404).json({
            success: false,
            message: 'Project not found or you do not have access'
          });
        }

        // Only allow updating draft projects
        if (existingProject[0].status !== 'draft') {
          await connection.rollback();
          return res.status(400).json({
            success: false,
            message: 'Only draft projects can be updated'
          });
        }

        projectCode = existingProject[0].project_code;

        // Update existing project
        await connection.execute(
          `UPDATE validation_projects SET
            project_title = ?,
            url_slug = ?,
            internal_reference = ?,
            description = ?,
            thumbnail = ?,
            validation_objective = ?,
            physician_instructions = ?,
            start_date = ?,
            deadline = ?,
            priority = ?,
            medical_department_id = ?,
            base_hourly_rate = ?,
            developer_hourly_rate = ?,
            updated_at = ?
          WHERE id = ?`,
          [
            project_title,
            urlSlug,
            internal_reference || null,
            description || null,
            thumbnail || null,
            validation_objective || null,
            physician_instructions || null,
            start_date || null,
            deadline || null,
            priority || 'normal',
            medical_department_id,
            baseHourlyRate,
            hourlyRate,
            now,
            project_id
          ]
        );
      } else {
        // Create new project
        projectCode = `VP-${nanoid(8).toUpperCase()}`;

        const [result] = await connection.execute(
          `INSERT INTO validation_projects (
            project_code, project_title, url_slug, internal_reference, description, thumbnail,
            validation_objective, physician_instructions,
            start_date, deadline, priority,
            developer_id, medical_department_id, base_hourly_rate, developer_hourly_rate,
            physician_count, reserved_hours, physician_compensation, total_estimated_cost,
            use_kasm, status, created_at, updated_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            projectCode,
            project_title,
            urlSlug,
            internal_reference || null,
            description || null,
            thumbnail || null,
            validation_objective || null,
            physician_instructions || null,
            start_date || null,
            deadline || null,
            priority || 'normal',
            developerId,
            medical_department_id,
            baseHourlyRate,
            hourlyRate,
            0,
            0,
            0,
            0,
            1,
            'draft',
            now,
            now
          ]
        );

        projectId = result.insertId;
      }

      await ValidationProjectController.insertSpecializations(connection, projectId, specializations, now);
      const budget = await ValidationProjectController.recalculateBudget(connection, projectId);
      await ValidationProjectController.upsertChecklist(connection, projectId, 1, 'Project setup', true, now);

      await connection.commit();

      res.status(200).json({
        success: true,
        message: is_draft ? 'Draft saved successfully' : 'Project setup saved',
        data: {
          project_id: projectId,
          project_code: projectCode,
          base_hourly_rate: baseHourlyRate,
          developer_hourly_rate: hourlyRate,
          ...budget,
          step: 1,
          is_draft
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
  // CALCULATE VOLUME METRICS (Live Auto-calculation)
  // ============================================
  static async calculateVolumeMetrics(req, res, next) {
    const connection = await pool.getConnection();
    try {
      const { project_id } = req.body;

      if (!project_id) {
        return res.status(400).json({
          success: false,
          message: 'project_id is required'
        });
      }

      // Read metrics from database (calculated in Step 3)
      const [volumeSettings] = await connection.execute(
        `SELECT hours_per_physician, forms_per_hour, max_forms_per_physician, total_cases, forms_per_case
         FROM project_volume_settings
         WHERE project_id = ?`,
        [project_id]
      );

      if (!volumeSettings.length) {
        return res.status(404).json({
          success: false,
          message: 'Volume settings not found. Please complete Step 3 first.'
        });
      }

      const settings = volumeSettings[0];
      const totalForms = (settings.total_cases || 0) * (settings.forms_per_case || 1);
      const totalWorkHours = (settings.hours_per_physician || 0) * (settings.max_forms_per_physician || 0) / (settings.forms_per_hour || 1);

      res.status(200).json({
        success: true,
        data: {
          hours_per_physician: parseFloat(settings.hours_per_physician || 0),
          forms_per_hour: parseFloat(settings.forms_per_hour || 0),
          max_forms_per_physician: Math.floor(settings.max_forms_per_physician || 0),
          total_forms: totalForms,
          total_work_hours: parseFloat(totalWorkHours.toFixed(2)),
          note: 'Metrics calculated in Step 3 using actual form estimation times.'
        }
      });
    } catch (error) {
      next(error);
    } finally {
      connection.release();
    }
  }

  // ============================================
  // STEP 2: WORKFORCE
  // ============================================
  static async saveStep2Workforce(req, res, next) {
    const connection = await pool.getConnection();
    try {
      const developerId = req.user.id;
      const {
        project_id,
        physician_count,
        minimum_years_experience,
        minimum_platform_rating,
        state_licensing_requirement,
        required_certifications,
        volume_settings,
        total_cases,
        forms_per_case,
        is_draft = true
      } = req.body;

      if (!project_id) {
        return res.status(400).json({
          success: false,
          message: 'Project ID is required'
        });
      }

      const vs = volume_settings || {};
      const volume = {
        total_cases: vs.total_cases ?? total_cases ?? 0,
        forms_per_case: vs.forms_per_case ?? forms_per_case ?? 1
      };

      if (!is_draft) {
        if (!physician_count || !state_licensing_requirement || !volume.total_cases) {
          return res.status(400).json({
            success: false,
            message: 'Number of physicians, state licensing requirement and total cases are required'
          });
        }
      }

      await connection.beginTransaction();

      const [project] = await connection.execute(
        'SELECT id, project_title FROM validation_projects WHERE id = ? AND developer_id = ?',
        [project_id, developerId]
      );

      if (!project.length) {
        await connection.rollback();
        return res.status(404).json({
          success: false,
          message: 'Project not found'
        });
      }

      const projectTitle = project[0].project_title;
      const now = new Date();
      await connection.execute(
        `UPDATE validation_projects SET physician_count = ?, updated_at = ? WHERE id = ?`,
        [physician_count || 0, now, project_id]
      );

      await connection.execute('DELETE FROM project_eligibility_rules WHERE project_id = ?', [project_id]);

      const eligibilityRules = [];
      if (minimum_years_experience != null && minimum_years_experience !== '') {
        eligibilityRules.push({
          rule_type: 'experience',
          rule_name: 'Minimum Years of Experience',
          rule_value: String(minimum_years_experience)
        });
      }
      if (minimum_platform_rating != null && minimum_platform_rating !== '') {
        eligibilityRules.push({
          rule_type: 'rating',
          rule_name: 'Minimum Platform Rating',
          rule_value: String(minimum_platform_rating)
        });
      }
      if (state_licensing_requirement) {
        eligibilityRules.push({
          rule_type: 'license',
          rule_name: 'State Licensing Requirement',
          rule_value: String(state_licensing_requirement)
        });
      }
      if (required_certifications) {
        eligibilityRules.push({
          rule_type: 'certification',
          rule_name: 'Required Certifications',
          rule_value: String(required_certifications)
        });
      }

      for (const rule of eligibilityRules) {
        await connection.execute(
          `INSERT INTO project_eligibility_rules (project_id, rule_type, rule_name, rule_value, is_required, created_at)
           VALUES (?, ?, ?, ?, 1, ?)`,
          [project_id, rule.rule_type, rule.rule_name, rule.rule_value, now]
        );
      }

      await connection.execute(
        `INSERT INTO project_volume_settings (
           project_id, total_cases, forms_per_case, created_at
         ) VALUES (?, ?, ?, ?)
         ON DUPLICATE KEY UPDATE
           total_cases = VALUES(total_cases),
           forms_per_case = VALUES(forms_per_case)`,
        [
          project_id,
          volume.total_cases || 0,
          volume.forms_per_case || 1,
          now
        ]
      );

      await ValidationProjectController.syncProjectCases(
        connection,
        project_id,
        volume.total_cases,
        projectTitle,
        now
      );

      const budget = await ValidationProjectController.recalculateBudget(connection, project_id);
      await ValidationProjectController.upsertChecklist(connection, project_id, 2, 'Physician & workload', true, now);

      await connection.commit();

      res.status(200).json({
        success: true,
        message: 'Workforce settings saved',
        data: {
          project_id,
          physician_count: physician_count || 0,
          volume_settings: volume,
          eligibility_rules_saved: eligibilityRules.length,
          ...budget,
          step: 2,
          is_draft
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
  // STEP 3: TOOLS
  // ============================================
  static async saveStep3Tools(req, res, next) {
    const connection = await pool.getConnection();
    try {
      const developerId = req.user.id;
      const {
        project_id,
        kasm_workspace_url,
        workspace_available_from,
        workspace_available_until,
        physician_access_expiry,
        workspace_usage_guidelines,
        physician_login_instructions,
        technical_support_email,
        case_form_mapping,
        is_draft = true
      } = req.body;

      if (!project_id) {
        return res.status(400).json({
          success: false,
          message: 'Project ID is required'
        });
      }

      // Validate cast URL format if provided (new Kasm cast-link logic)
      let parsedUrl = null;
      if (kasm_workspace_url) {
        parsedUrl = parseCastUrl(kasm_workspace_url);
        if (!parsedUrl) {
          return res.status(400).json({
            success: false,
            message: 'Invalid Kasm cast URL format. Must be: https://<host>/#/cast/<key> (or leave blank for non-Kasm projects)'
          });
        }
      }

      // Validate date ranges if provided
      if (workspace_available_from && workspace_available_until && physician_access_expiry) {
        const fromDate = new Date(workspace_available_from);
        const untilDate = new Date(workspace_available_until);
        const expiryDate = new Date(physician_access_expiry);

        if (fromDate > untilDate) {
          return res.status(400).json({
            success: false,
            message: 'Workspace available from date must be before available until date'
          });
        }

        if (untilDate > expiryDate) {
          return res.status(400).json({
            success: false,
            message: 'Workspace available until date must be before physician access expiry date'
          });
        }
      }

      if (!is_draft) {
        if (!kasm_workspace_url || !physician_access_expiry || !physician_login_instructions) {
          return res.status(400).json({
            success: false,
            message: 'Kasm workspace URL, physician access expiry and login instructions are required'
          });
        }
      }

      await connection.beginTransaction();

      const [project] = await connection.execute(
        `SELECT vp.id, vp.status, pvs.forms_per_case
         FROM validation_projects vp
         LEFT JOIN project_volume_settings pvs ON vp.id = pvs.project_id
         WHERE vp.id = ? AND vp.developer_id = ?`,
        [project_id, developerId]
      );

      if (!project.length) {
        await connection.rollback();
        return res.status(404).json({
          success: false,
          message: 'Project not found'
        });
      }

      // Only allow editing while in draft status (new security constraint)
      if (!is_draft && project[0].status !== 'draft') {
        await connection.rollback();
        return res.status(409).json({
          success: false,
          message: 'Workspace settings can only be edited while project is in draft status'
        });
      }

      const formsPerCase = Number(project[0].forms_per_case || 1);
      const now = new Date();

      // Handle Kasm host management (new logic)
      let kasmHostId = null;
      if (parsedUrl) {
        const host = await KasmHost.findOrCreate(developerId, parsedUrl.host);
        kasmHostId = host.id;

        // Auto-confirm checklist when Kasm URL is valid
        await KasmHost.confirmChecklist(host.id);
      }

      await connection.execute(
        `UPDATE validation_projects SET
          use_kasm = ?,
          kasm_workspace_url = ?,
          kasm_host_id = ?,
          kasm_link_updated_at = ?,
          workspace_available_from = ?,
          workspace_available_until = ?,
          physician_access_expiry = ?,
          workspace_usage_guidelines = ?,
          physician_login_instructions = ?,
          technical_support_email = ?,
          updated_at = ?
        WHERE id = ?`,
        [
          kasm_workspace_url ? 1 : 0,
          parsedUrl ? parsedUrl.url : null,
          kasmHostId,
          parsedUrl ? now : null,
          workspace_available_from || null,
          workspace_available_until || null,
          physician_access_expiry || null,
          workspace_usage_guidelines || null,
          physician_login_instructions || 'Click Open workspace. No separate login is needed.',
          technical_support_email || null,
          now,
          project_id
        ]
      );

      await connection.execute('DELETE FROM project_case_form_mapping WHERE project_id = ?', [project_id]);

      if (Array.isArray(case_form_mapping) && case_form_mapping.length) {
        for (const mapping of case_form_mapping) {
          const formIds = Array.isArray(mapping.form_template_ids)
            ? mapping.form_template_ids.filter(Boolean)
            : mapping.form_template_id
              ? [mapping.form_template_id]
              : [];

          if (!formIds.length) continue;

          const placeholders = formIds.map(() => '?').join(',');
          const [formRows] = await connection.execute(
            `SELECT id, title, estimated_completion_time FROM form_templates WHERE id IN (${placeholders})`,
            formIds
          );
          if (formRows.length !== formIds.length) {
            await connection.rollback();
            return res.status(400).json({
              success: false,
              message: 'One or more selected form templates were not found'
            });
          }
          const missingTime = formRows.find((f) => !f.estimated_completion_time || Number(f.estimated_completion_time) < 1);
          if (missingTime) {
            await connection.rollback();
            return res.status(400).json({
              success: false,
              message: `Form "${missingTime.title}" is missing estimated_completion_time (minutes)`
            });
          }

          if (formsPerCase === 1 && formIds.length > 1) {
            await connection.rollback();
            return res.status(400).json({
              success: false,
              message: `Forms per case is 1. Only 1 form can be selected per case. Case ${mapping.case_code || mapping.case_id} has ${formIds.length} forms.`
            });
          }

          if (formsPerCase > 1 && formIds.length > formsPerCase) {
            await connection.rollback();
            return res.status(400).json({
              success: false,
              message: `Maximum ${formsPerCase} forms allowed per case`
            });
          }

          let caseId = mapping.case_id;
          if (!caseId && mapping.case_code) {
            const [caseResult] = await connection.execute(
              'SELECT id FROM project_cases WHERE project_id = ? AND case_code = ?',
              [project_id, mapping.case_code]
            );
            if (caseResult.length) caseId = caseResult[0].id;
          }

          if (!caseId) continue;

          for (let i = 0; i < formIds.length; i++) {
            await connection.execute(
              `INSERT INTO project_case_form_mapping (project_id, case_id, form_template_id, form_order, is_required, created_at)
               VALUES (?, ?, ?, ?, 1, ?)`,
              [project_id, caseId, formIds[i], i + 1, now]
            );
          }
        }
      }

      await ValidationProjectController.upsertChecklist(connection, project_id, 3, 'Workspace setup', true, now);

      const formWorkload = await ValidationProjectController.applyFormEstimatedWorkload(connection, project_id);
      const budget = formWorkload
        ? await ValidationProjectController.recalculateBudget(connection, project_id)
        : null;

      await connection.commit();

      res.status(200).json({
        success: true,
        message: 'Workspace settings saved',
        data: {
          project_id,
          forms_per_case: formsPerCase,
          form_workload: formWorkload,
          kasm_host_id: kasmHostId,
          host_status: kasmHostId ? 'pending' : null,
          ...budget,
          step: 3,
          is_draft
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
  // STEP 4: PUBLISH (pricing lives in step 1)
  // ============================================
  static async saveStep4Budget(req, res, next) {
    const connection = await pool.getConnection();
    try {
      const developerId = req.user.id;
      const {
        project_id,
        developer_hourly_rate,
        is_draft = true
      } = req.body;

      if (!project_id) {
        return res.status(400).json({
          success: false,
          message: 'Project ID is required'
        });
      }

      await connection.beginTransaction();

      const [project] = await connection.execute(
        'SELECT id, base_hourly_rate FROM validation_projects WHERE id = ? AND developer_id = ?',
        [project_id, developerId]
      );

      if (!project.length) {
        await connection.rollback();
        return res.status(404).json({
          success: false,
          message: 'Project not found'
        });
      }

      const baseRate = Number(project[0].base_hourly_rate);
      const hourlyRate = developer_hourly_rate != null ? Number(developer_hourly_rate) : baseRate;

      if (hourlyRate < baseRate) {
        await connection.rollback();
        return res.status(400).json({
          success: false,
          message: `Physician hourly rate cannot be lower than department base rate (${baseRate})`
        });
      }

      const now = new Date();
      await connection.execute(
        `UPDATE validation_projects SET
          developer_hourly_rate = ?,
          updated_at = ?
        WHERE id = ?`,
        [hourlyRate, now, project_id]
      );

      const budget = await ValidationProjectController.recalculateBudget(connection, project_id);
      await connection.commit();

      res.status(200).json({
        success: true,
        message: 'Pricing updated. Use publish endpoint for step 4 review.',
        data: {
          project_id,
          base_hourly_rate: baseRate,
          developer_hourly_rate: hourlyRate,
          ...budget,
          step: 1,
          is_draft
        }
      });
    } catch (error) {
      await connection.rollback();
      next(error);
    } finally {
      connection.release();
    }
  }

  static async publishProject(req, res, next) {
    const connection = await pool.getConnection();
    try {
      const developerId = req.user.id;
      const {
        project_id,
        payment_method,
        payment_terms_accepted,
        escrow_terms_accepted,
        funding_confirmed,
        demo_funded,
        is_draft = false
      } = req.body;

      if (!project_id) {
        return res.status(400).json({
          success: false,
          message: 'Project ID is required'
        });
      }

      const funded = !!(funding_confirmed || demo_funded);

      if (!is_draft) {
        if (!payment_terms_accepted || !escrow_terms_accepted) {
          return res.status(400).json({
            success: false,
            message: 'Payment terms and escrow terms must be accepted before publishing'
          });
        }
        if (!payment_method || !['credit_card', 'wire_transfer', 'ach'].includes(payment_method)) {
          return res.status(400).json({
            success: false,
            message: 'Select a payment method: credit_card, wire_transfer, or ach'
          });
        }
        if (!funded) {
          return res.status(400).json({
            success: false,
            message: 'Funding confirmation is required before publishing'
          });
        }
      }

      await connection.beginTransaction();

      const [project] = await connection.execute(
        `SELECT vp.id, vp.project_title, vp.validation_objective, vp.physician_instructions,
                vp.start_date, vp.deadline, vp.kasm_workspace_url, vp.physician_count,
                pvs.total_cases, md.physician_base_hourly_rate
         FROM validation_projects vp
         LEFT JOIN project_volume_settings pvs ON pvs.project_id = vp.id
         LEFT JOIN medical_departments md ON vp.medical_department_id = md.id
         WHERE vp.id = ? AND vp.developer_id = ?`,
        [project_id, developerId]
      );

      if (!project.length) {
        await connection.rollback();
        return res.status(404).json({
          success: false,
          message: 'Project not found'
        });
      }

      if (!is_draft) {
        const p = project[0];
        const missing = [];
        if (!p.project_title) missing.push('project title');
        if (!p.validation_objective) missing.push('validation objective');
        if (!p.physician_instructions) missing.push('physician instructions');
        if (!p.start_date || !p.deadline) missing.push('schedule');
        if (!p.physician_count) missing.push('physician count');
        if (!p.total_cases) missing.push('total cases');
        if (!p.kasm_workspace_url) missing.push('Kasm workspace URL');
        if (!p.physician_base_hourly_rate || p.physician_base_hourly_rate <= 0) missing.push('physician hourly rate in department settings');
        if (missing.length) {
          await connection.rollback();
          return res.status(400).json({
            success: false,
            message: `Complete required fields before publish: ${missing.join(', ')}`
          });
        }
      }

      const now = new Date();
      await connection.execute(
        `INSERT INTO project_terms_acceptance
          (project_id, payment_method, payment_terms_accepted, payment_terms_accepted_at,
           escrow_terms_accepted, escrow_terms_accepted_at, funding_confirmed, funding_confirmed_at, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
         ON DUPLICATE KEY UPDATE
           payment_method = VALUES(payment_method),
           payment_terms_accepted = VALUES(payment_terms_accepted),
           payment_terms_accepted_at = VALUES(payment_terms_accepted_at),
           escrow_terms_accepted = VALUES(escrow_terms_accepted),
           escrow_terms_accepted_at = VALUES(escrow_terms_accepted_at),
           funding_confirmed = VALUES(funding_confirmed),
           funding_confirmed_at = VALUES(funding_confirmed_at)`,
        [
          project_id,
          payment_method || null,
          payment_terms_accepted ? 1 : 0,
          payment_terms_accepted ? now : null,
          escrow_terms_accepted ? 1 : 0,
          escrow_terms_accepted ? now : null,
          funded ? 1 : 0,
          funded ? now : null,
          now
        ]
      );

      const newStatus = is_draft ? 'draft' : 'pending_review';

      await connection.execute(
        `UPDATE validation_projects SET
          payment_method = ?,
          funding_confirmed = ?,
          status = ?,
          published_at = ?,
          updated_at = ?
        WHERE id = ?`,
        [
          payment_method || null,
          funded ? 1 : 0,
          newStatus,
          !is_draft ? now : null,
          now,
          project_id
        ]
      );

      await ValidationProjectController.upsertChecklist(connection, project_id, 1, 'Project setup', true, now);
      await ValidationProjectController.upsertChecklist(connection, project_id, 2, 'Physician & workload', true, now);
      await ValidationProjectController.upsertChecklist(connection, project_id, 3, 'Workspace setup', true, now);

      await connection.commit();

      res.status(200).json({
        success: true,
        message: is_draft ? 'Draft saved successfully' : 'Project submitted for review',
        data: {
          project_id,
          status: newStatus,
          payment_method: payment_method || null,
          funding_confirmed: funded,
          step: 4,
          is_draft
        }
      });
    } catch (error) {
      await connection.rollback();
      next(error);
    } finally {
      connection.release();
    }
  }

  static async getProjectSummary(req, res, next) {
    const connection = await pool.getConnection();
    try {
      const developerId = req.user.id;
      const { project_id } = req.params;

      const [project] = await connection.execute(
        `SELECT vp.*, md.name as department_name
         FROM validation_projects vp
         LEFT JOIN medical_departments md ON vp.medical_department_id = md.id
         WHERE vp.id = ? AND vp.developer_id = ?`,
        [project_id, developerId]
      );

      if (!project.length) {
        return res.status(404).json({
          success: false,
          message: 'Project not found'
        });
      }

      const [specializations] = await connection.execute(
        `SELECT ps.*, mc.name as category_name, mc.parent_id
         FROM project_specializations ps
         LEFT JOIN medical_categories mc ON ps.medical_category_id = mc.id
         WHERE ps.project_id = ?`,
        [project_id]
      );

      const [eligibilityRules] = await connection.execute(
        'SELECT * FROM project_eligibility_rules WHERE project_id = ?',
        [project_id]
      );

      const [volumeSettings] = await connection.execute(
        'SELECT * FROM project_volume_settings WHERE project_id = ?',
        [project_id]
      );

      const [termsAcceptance] = await connection.execute(
        'SELECT * FROM project_terms_acceptance WHERE project_id = ?',
        [project_id]
      );

      const [checklist] = await connection.execute(
        'SELECT * FROM project_submission_checklist WHERE project_id = ? ORDER BY sort_order',
        [project_id]
      );

      const [cases] = await connection.execute(
        'SELECT * FROM project_cases WHERE project_id = ? ORDER BY case_number',
        [project_id]
      );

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

      // Get assigned physicians for this project (sanitized data for developers)
      const [physicians] = await connection.execute(
        `SELECT pp.*,
                p.id as physician_id, p.uuid,
                p.anonymous_name,
                p.professional_title, p.career_start_year,
                p.board_certified,
                p.is_approved, p.status as physician_status
         FROM project_physicians pp
         JOIN physicians p ON pp.physician_id = p.id
         WHERE pp.project_id = ? AND pp.record_status = 1
         ORDER BY pp.requested_at DESC`,
        [project_id]
      );

      // Fetch departments and categories for each physician
      for (const physician of physicians) {
        const physicianId = physician.physician_id;

        // Get primary specialty from physician_departments
        const [primarySpecialty] = await connection.execute(
          `SELECT md.name as department_name
           FROM physician_departments pd
           LEFT JOIN medical_departments md ON pd.medical_department_id = md.id
           WHERE pd.physician_id = ? AND pd.is_primary = 1 AND pd.status = 1
           LIMIT 1`,
          [physicianId]
        );

        // Get medical departments
        const [departments] = await connection.execute(
          `SELECT pd.*, md.name as department_name
           FROM physician_departments pd
           LEFT JOIN medical_departments md ON pd.medical_department_id = md.id
           WHERE pd.physician_id = ? AND pd.status = 1`,
          [physicianId]
        );

        // Get medical categories
        const [categories] = await connection.execute(
          `SELECT pc.*, mc.name as category_name, mc.parent_id
           FROM physician_categories pc
           LEFT JOIN medical_categories mc ON pc.medical_category_id = mc.id
           WHERE pc.physician_id = ? AND pc.status = 1`,
          [physicianId]
        );

        // Get country name from country_codes
        const [country] = await connection.execute(
          `SELECT cc.name as country_name, cc.code as country_code
           FROM country_codes cc
           WHERE cc.id = (SELECT country_code_id FROM physicians WHERE id = ?)`,
          [physicianId]
        );

        // Get AI annotation experience
        const [aiExp] = await connection.execute(
          `SELECT ae.name as experience_name, ae.description as experience_description
           FROM physician_ai_experiences pae
           LEFT JOIN ai_annotation_experiences ae ON pae.ai_annotation_experience_id = ae.id
           WHERE pae.physician_id = ? AND pae.status = 1
           LIMIT 1`,
          [physicianId]
        );

        physician.primary_specialty = primarySpecialty[0]?.department_name || null;
        physician.departments = departments;
        physician.categories = categories;
        physician.country_name = country[0]?.country_name || null;
        physician.country_code = country[0]?.country_code || null;
        physician.ai_annotation_experience = aiExp[0]?.experience_name || null;
        physician.ai_annotation_experience_description = aiExp[0]?.experience_description || null;
      }

      // Remove physician_compensation from developer response (admin-only field)
      const { physician_compensation, ...projectData } = project[0];

      res.status(200).json({
        success: true,
        data: {
          project: projectData,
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
  // GET PROJECT BY URL SLUG (Full summary data)
  // ============================================
  static async getProjectBySlug(req, res, next) {
    const connection = await pool.getConnection();
    try {
      const developerId = req.user.id;
      const { url_slug } = req.params;

      const [project] = await connection.execute(
        `SELECT vp.*, md.name as department_name
         FROM validation_projects vp
         LEFT JOIN medical_departments md ON vp.medical_department_id = md.id
         WHERE vp.url_slug = ? AND vp.developer_id = ?`,
        [url_slug, developerId]
      );

      if (!project.length) {
        return res.status(404).json({
          success: false,
          message: 'Project not found'
        });
      }

      const projectId = project[0].id;

      const [specializations] = await connection.execute(
        `SELECT ps.*, mc.name as category_name, mc.parent_id
         FROM project_specializations ps
         LEFT JOIN medical_categories mc ON ps.medical_category_id = mc.id
         WHERE ps.project_id = ?`,
        [projectId]
      );

      const [eligibilityRules] = await connection.execute(
        'SELECT * FROM project_eligibility_rules WHERE project_id = ?',
        [projectId]
      );

      const [volumeSettings] = await connection.execute(
        'SELECT * FROM project_volume_settings WHERE project_id = ?',
        [projectId]
      );

      const [termsAcceptance] = await connection.execute(
        'SELECT * FROM project_terms_acceptance WHERE project_id = ?',
        [projectId]
      );

      const [checklist] = await connection.execute(
        'SELECT * FROM project_submission_checklist WHERE project_id = ? ORDER BY sort_order',
        [projectId]
      );

      const [cases] = await connection.execute(
        'SELECT * FROM project_cases WHERE project_id = ? ORDER BY case_number',
        [projectId]
      );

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

      // Get assigned physicians for this project (sanitized data for developers)
      const [physicians] = await connection.execute(
        `SELECT pp.*,
                p.id as physician_id, p.uuid,
                p.anonymous_name,
                p.professional_title, p.career_start_year,
                p.board_certified, p.ai_annotation_experience,
                p.is_approved, p.status as physician_status
         FROM project_physicians pp
         JOIN physicians p ON pp.physician_id = p.id
         WHERE pp.project_id = ? AND pp.record_status = 1
         ORDER BY pp.requested_at DESC`,
        [projectId]
      );

      // Fetch departments and categories for each physician
      for (const physician of physicians) {
        const physicianId = physician.physician_id;

        // Get primary specialty from physician_departments
        const [primarySpecialty] = await connection.execute(
          `SELECT md.name as department_name
           FROM physician_departments pd
           LEFT JOIN medical_departments md ON pd.medical_department_id = md.id
           WHERE pd.physician_id = ? AND pd.is_primary = 1 AND pd.status = 1
           LIMIT 1`,
          [physicianId]
        );

        // Get medical departments
        const [departments] = await connection.execute(
          `SELECT pd.*, md.name as department_name
           FROM physician_departments pd
           LEFT JOIN medical_departments md ON pd.medical_department_id = md.id
           WHERE pd.physician_id = ? AND pd.status = 1`,
          [physicianId]
        );

        // Get medical categories
        const [categories] = await connection.execute(
          `SELECT pc.*, mc.name as category_name, mc.parent_id
           FROM physician_categories pc
           LEFT JOIN medical_categories mc ON pc.medical_category_id = mc.id
           WHERE pc.physician_id = ? AND pc.status = 1`,
          [physicianId]
        );

        // Get country name from country_codes
        const [country] = await connection.execute(
          `SELECT cc.name as country_name, cc.code as country_code
           FROM country_codes cc
           WHERE cc.id = (SELECT country_code_id FROM physicians WHERE id = ?)`,
          [physicianId]
        );

        // Get AI annotation experience
        const [aiExp] = await connection.execute(
          `SELECT ae.name as experience_name, ae.description as experience_description
           FROM physician_ai_experiences pae
           LEFT JOIN ai_annotation_experiences ae ON pae.ai_annotation_experience_id = ae.id
           WHERE pae.physician_id = ? AND pae.status = 1
           LIMIT 1`,
          [physicianId]
        );

        physician.primary_specialty = primarySpecialty[0]?.department_name || null;
        physician.departments = departments;
        physician.categories = categories;
        physician.country_name = country[0]?.country_name || null;
        physician.country_code = country[0]?.country_code || null;
        physician.ai_annotation_experience = aiExp[0]?.experience_name || null;
        physician.ai_annotation_experience_description = aiExp[0]?.experience_description || null;
      }

      // Remove physician_compensation from developer response (admin-only field)
      const { physician_compensation, ...projectData } = project[0];

      res.status(200).json({
        success: true,
        data: {
          project: projectData,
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

  static async listProjects(req, res, next) {
    const connection = await pool.getConnection();
    try {
      const developerId = req.user.id;
      const { status, page = 1, limit = 20 } = req.query;
      const offset = (Number(page) - 1) * Number(limit);

      let query = `
        SELECT vp.*, md.name as department_name
        FROM validation_projects vp
        LEFT JOIN medical_departments md ON vp.medical_department_id = md.id
        WHERE vp.developer_id = ?
      `;
      const params = [developerId];

      if (status) {
        query += ' AND vp.status = ?';
        params.push(status);
      }

      query += ' ORDER BY vp.created_at DESC LIMIT ? OFFSET ?';
      params.push(Number(limit), offset);

      const [projects] = await connection.query(query, params);

      // Remove physician_compensation from developer response (admin-only field)
      const projectsSanitized = projects.map(project => {
        const { physician_compensation, ...projectData } = project;
        return projectData;
      });

      let countQuery = 'SELECT COUNT(*) as total FROM validation_projects WHERE developer_id = ?';
      const countParams = [developerId];
      if (status) {
        countQuery += ' AND status = ?';
        countParams.push(status);
      }
      const [countResult] = await connection.execute(countQuery, countParams);

      res.status(200).json({
        success: true,
        data: {
          projects: projectsSanitized,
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

  static async deleteProject(req, res, next) {
    const connection = await pool.getConnection();
    try {
      const developerId = req.user.id;
      const { project_id } = req.params;

      const [project] = await connection.execute(
        'SELECT id, status FROM validation_projects WHERE id = ? AND developer_id = ?',
        [project_id, developerId]
      );

      if (!project.length) {
        return res.status(404).json({
          success: false,
          message: 'Project not found'
        });
      }

      if (project[0].status !== 'draft') {
        return res.status(400).json({
          success: false,
          message: 'Only draft projects can be deleted'
        });
      }

      await connection.execute('DELETE FROM validation_projects WHERE id = ?', [project_id]);

      res.status(200).json({
        success: true,
        message: 'Project deleted successfully'
      });
    } catch (error) {
      next(error);
    } finally {
      connection.release();
    }
  }

  static async getDepartmentPricing(req, res, next) {
    const connection = await pool.getConnection();
    try {
      const { department_id } = req.params;

      const [department] = await connection.execute(
        'SELECT id, name, base_hourly_rate, currency, min_rate_increase_percent FROM medical_departments WHERE id = ? AND is_active = 1',
        [department_id]
      );

      if (!department.length) {
        return res.status(404).json({
          success: false,
          message: 'Department not found'
        });
      }

      res.status(200).json({
        success: true,
        data: department[0]
      });
    } catch (error) {
      next(error);
    } finally {
      connection.release();
    }
  }

  static async getProjectCases(req, res, next) {
    const connection = await pool.getConnection();
    try {
      const developerId = req.user.id;
      const { project_id } = req.params;

      const [project] = await connection.execute(
        'SELECT id FROM validation_projects WHERE id = ? AND developer_id = ?',
        [project_id, developerId]
      );

      if (!project.length) {
        return res.status(404).json({
          success: false,
          message: 'Project not found'
        });
      }

      const [volumeSettings] = await connection.execute(
        'SELECT forms_per_case, total_cases FROM project_volume_settings WHERE project_id = ?',
        [project_id]
      );

      const [cases] = await connection.execute(
        'SELECT * FROM project_cases WHERE project_id = ? ORDER BY case_number',
        [project_id]
      );

      const [mappings] = await connection.execute(
        `SELECT pcfm.*, ft.title as form_title, ft.estimated_completion_time
         FROM project_case_form_mapping pcfm
         LEFT JOIN form_templates ft ON pcfm.form_template_id = ft.id
         WHERE pcfm.project_id = ?
         ORDER BY pcfm.case_id, pcfm.form_order`,
        [project_id]
      );

      const caseMap = {};
      mappings.forEach((mapping) => {
        if (!caseMap[mapping.case_id]) caseMap[mapping.case_id] = [];
        caseMap[mapping.case_id].push(mapping);
      });

      const casesWithForms = cases.map((c) => ({
        ...c,
        form_mappings: caseMap[c.id] || []
      }));

      res.status(200).json({
        success: true,
        data: {
          cases: casesWithForms,
          forms_per_case: volumeSettings[0]?.forms_per_case || 1,
          total_cases: volumeSettings[0]?.total_cases || cases.length
        }
      });
    } catch (error) {
      next(error);
    } finally {
      connection.release();
    }
  }

  // ============================================
  // ROTATE WORKSPACE LINK (published only, approved host)
  // ============================================
  static async rotateWorkspaceLink(req, res, next) {
    const connection = await pool.getConnection();
    try {
      const developerId = req.user.id;
      const { project_id } = req.params;
      const { kasm_workspace_url } = req.body;

      if (!project_id) {
        return res.status(400).json({
          success: false,
          message: 'Project ID is required'
        });
      }

      if (!kasm_workspace_url) {
        return res.status(400).json({
          success: false,
          message: 'Kasm workspace URL is required'
        });
      }

      // Validate cast URL format
      const parsedUrl = parseCastUrl(kasm_workspace_url);
      if (!parsedUrl) {
        return res.status(400).json({
          success: false,
          message: 'Invalid Kasm cast URL format. Must be: https://<host>/#/cast/<key>'
        });
      }

      await connection.beginTransaction();

      // Check project ownership
      const [project] = await connection.execute(
        `SELECT vp.id, vp.status, vp.kasm_host_id, kh.host, kh.status as host_status, kh.developer_id
         FROM validation_projects vp
         LEFT JOIN kasm_hosts kh ON vp.kasm_host_id = kh.id
         WHERE vp.id = ? AND vp.developer_id = ?`,
        [project_id, developerId]
      );

      if (!project.length) {
        await connection.rollback();
        return res.status(404).json({
          success: false,
          message: 'Project not found'
        });
      }

      const proj = project[0];

      // Host must exist and be approved
      if (!proj.kasm_host_id || !proj.host) {
        await connection.rollback();
        return res.status(400).json({
          success: false,
          message: 'Project does not have an approved Kasm host. Please contact support.'
        });
      }

      if (proj.host_status !== 'approved') {
        await connection.rollback();
        return res.status(400).json({
          success: false,
          message: 'Kasm host must be approved before rotating links'
        });
      }

      // Host must belong to this developer
      if (proj.developer_id !== developerId) {
        await connection.rollback();
        return res.status(403).json({
          success: false,
          message: 'You can only rotate links for your own approved hosts'
        });
      }

      // New URL must be from the same approved host
      if (proj.host !== parsedUrl.host) {
        await connection.rollback();
        return res.status(400).json({
          success: false,
          message: 'New cast URL must be from the same approved Kasm host'
        });
      }

      // Update project with new URL
      const now = new Date();
      await connection.execute(
        `UPDATE validation_projects SET
          kasm_workspace_url = ?,
          kasm_link_updated_at = NOW(),
          kasm_rotation_requested_at = NULL,
          updated_at = ?
        WHERE id = ?`,
        [parsedUrl.url, now, project_id]
      );

      // Log the link change
      await WorkspaceAccessLog.log(
        project_id,
        'developer',
        developerId,
        'link_changed',
        req.ip,
        req.get('user-agent')
      );

      await connection.commit();

      res.status(200).json({
        success: true,
        message: 'Workspace link rotated successfully',
        data: {
          project_id,
          kasm_workspace_url: parsedUrl.url,
          kasm_link_updated_at: now
        }
      });
    } catch (error) {
      await connection.rollback();
      next(error);
    } finally {
      connection.release();
    }
  }

  // Get comprehensive project data with cases, assignments, and form submissions (Developer only)
  static async getProjectComprehensiveData(req, res) {
    try {
      const { project_id } = req.params;
      const { id: developer_id } = req.user;

      // Verify developer owns the project
      const [project] = await pool.execute(
        'SELECT developer_id FROM validation_projects WHERE id = ?',
        [project_id]
      );

      if (project.length === 0 || project[0].developer_id !== developer_id) {
        return res.status(403).json({
          success: false,
          message: 'You do not have permission to view data for this project',
        });
      }

      // Get project details
      const [projectDetails] = await pool.execute(
        `SELECT id, project_code, project_title, description, validation_objective,
                workspace_available_from, workspace_available_until, physician_access_expiry,
                status, use_kasm, kasm_workspace_url
         FROM validation_projects
         WHERE id = ?`,
        [project_id]
      );

      if (projectDetails.length === 0) {
        return res.status(404).json({
          success: false,
          message: 'Project not found',
        });
      }

      // Get all cases for the project
      const [cases] = await pool.execute(
        `SELECT id, case_code, case_number, sort_order,
                total_assigned_count, total_completed_count
         FROM project_cases
         WHERE project_id = ?
         ORDER BY sort_order ASC`,
        [project_id]
      );

      // Get assignments and form data for each case
      const casesWithAssignments = await Promise.all(
        cases.map(async (caseRow) => {
          // Get all assignments for this case
          const [assignments] = await pool.execute(
            `SELECT pca.*,
                    p.email as physician_email,
                    p.first_name as physician_first_name,
                    p.last_name as physician_last_name,
                    p.anonymous_name
             FROM physician_case_assignments pca
             JOIN physicians p ON pca.physician_id = p.id
             WHERE pca.case_id = ? AND pca.is_active = 1
             ORDER BY pca.assigned_at ASC`,
            [caseRow.id]
          );

          // Get form submissions for each assignment
          const assignmentsWithSubmissions = await Promise.all(
            assignments.map(async (assignment) => {
              const [submissions] = await pool.execute(
                `SELECT fs.*, ft.title as form_title, ft.description as form_description
                 FROM form_submissions fs
                 JOIN form_templates ft ON fs.form_template_id = ft.id
                 WHERE fs.physician_case_assignment_id = ? AND fs.status = 1`,
                [assignment.id]
              );

              // Get form submission data for each submission
              const submissionsWithData = await Promise.all(
                submissions.map(async (submission) => {
                  const [data] = await pool.execute(
                    `SELECT fsd.*, ff.field_label, ff.field_name, ff.field_type
                     FROM form_submission_data fsd
                     LEFT JOIN form_fields ff ON fsd.form_field_id = ff.id
                     WHERE fsd.form_submission_id = ? AND fsd.status = 1
                     ORDER BY ff.sort_order ASC`,
                    [submission.id]
                  );

                  return {
                    submission_id: submission.id,
                    form_template_id: submission.form_template_id,
                    form_title: submission.form_title,
                    form_description: submission.form_description,
                    submission_status: submission.submission_status,
                    submitted_at: submission.submitted_at,
                    form_data: data.map(d => ({
                      field_label: d.field_label,
                      field_name: d.field_name,
                      field_type: d.field_type,
                      text_value: d.text_value,
                      number_value: d.number_value,
                      date_value: d.date_value,
                      file_url: d.file_url,
                      array_value: d.array_value ? (typeof d.array_value === 'string' ? JSON.parse(d.array_value) : d.array_value) : null,
                    })),
                  };
                })
              );

              return {
                assignment_id: assignment.id,
                assignment_uuid: assignment.assignment_uuid,
                status: assignment.status,
                physician: {
                  id: assignment.physician_id,
                  email: assignment.physician_email,
                  first_name: assignment.physician_first_name,
                  last_name: assignment.physician_last_name,
                  anonymous_name: assignment.anonymous_name,
                },
                assigned_at: assignment.assigned_at,
                started_at: assignment.started_at,
                submitted_at: assignment.submitted_at,
                completed_at: assignment.completed_at,
                reviewer_comments: assignment.reviewer_comments,
                clarification_requests: assignment.clarification_requests ? (typeof assignment.clarification_requests === 'string' ? JSON.parse(assignment.clarification_requests) : assignment.clarification_requests) : null,
                submissions: submissionsWithData,
              };
            })
          );

          return {
            case_id: caseRow.id,
            case_code: caseRow.case_code,
            case_number: caseRow.case_number,
            sort_order: caseRow.sort_order,
            total_assigned_count: caseRow.total_assigned_count,
            total_completed_count: caseRow.total_completed_count,
            assignments: assignmentsWithSubmissions,
          };
        })
      );

      res.status(200).json({
        success: true,
        data: {
          project: projectDetails[0],
          cases: casesWithAssignments,
        },
      });
    } catch (error) {
      console.error('Error getting project comprehensive data:', error);
      res.status(500).json({
        success: false,
        message: 'Failed to get project comprehensive data',
        error: error.message,
      });
    }
  }
}

export default ValidationProjectController;
