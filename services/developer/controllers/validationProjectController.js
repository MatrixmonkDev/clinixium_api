import pool from '../../../config/database.js';
import { nanoid } from 'nanoid';

class ValidationProjectController {
  static async recalculateBudget(connection, projectId) {
    const [rows] = await connection.execute(
      `SELECT vp.developer_hourly_rate, vp.platform_fee_percent, vp.physician_count,
              pvs.hours_per_physician
       FROM validation_projects vp
       LEFT JOIN project_volume_settings pvs ON pvs.project_id = vp.id
       WHERE vp.id = ?`,
      [projectId]
    );
    if (!rows.length) return null;

    const rate = Number(rows[0].developer_hourly_rate || 0);
    const feePct = Number(rows[0].platform_fee_percent || 0);
    const physicianCount = Number(rows[0].physician_count || 0);
    const hoursPerPhysician = Number(rows[0].hours_per_physician || 0);
    const reservedHours = hoursPerPhysician * physicianCount;
    const physicianCompensation = rate * reservedHours;
    const platformFeeAmount = physicianCompensation * (feePct / 100);
    const totalEstimatedCost = physicianCompensation + platformFeeAmount;

    await connection.execute(
      `UPDATE validation_projects SET
        reserved_hours = ?,
        physician_compensation = ?,
        platform_fee_amount = ?,
        total_estimated_cost = ?
       WHERE id = ?`,
      [reservedHours, physicianCompensation, platformFeeAmount, totalEstimatedCost, projectId]
    );

    return {
      reserved_hours: reservedHours,
      physician_compensation: physicianCompensation,
      platform_fee_amount: platformFeeAmount,
      total_estimated_cost: totalEstimatedCost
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
      `SELECT vp.physician_count, pvs.total_cases, pvs.independent_review_count
       FROM validation_projects vp
       LEFT JOIN project_volume_settings pvs ON pvs.project_id = vp.id
       WHERE vp.id = ?`,
      [projectId]
    );

    const physicianCount = Number(proj[0]?.physician_count || 0);
    const totalCases = Number(proj[0]?.total_cases || mappedCases);
    const independentReviews = Number(proj[0]?.independent_review_count || 1);
    if (!physicianCount || !totalCases) return null;

    const totalReviewMinutes = avgMinutesPerCase * totalCases * independentReviews;
    const hoursPerPhysician = Math.round((totalReviewMinutes / 60 / physicianCount) * 100) / 100;
    const formsPerHour = avgMinutesPerForm > 0
      ? Math.round((60 / avgMinutesPerForm) * 100) / 100
      : 0;

    await connection.execute(
      `UPDATE project_volume_settings SET
         hours_per_physician = ?,
         forms_per_hour = ?
       WHERE project_id = ?`,
      [hoursPerPhysician, formsPerHour, projectId]
    );

    return {
      estimated_completion_time_minutes: avgMinutesPerForm,
      estimated_minutes_per_case: Math.round(avgMinutesPerCase * 100) / 100,
      hours_per_physician: hoursPerPhysician,
      forms_per_hour: formsPerHour,
      total_review_minutes: Math.round(totalReviewMinutes * 100) / 100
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

  static async syncProjectCases(connection, projectId, totalCases, prefix, now) {
    const casePrefix = (prefix && String(prefix).trim()) || 'CASE';
    const [existing] = await connection.execute(
      'SELECT id, case_number FROM project_cases WHERE project_id = ? ORDER BY case_number',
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
        const caseCode = `${casePrefix}-${String(i).padStart(6, '0')}`;
        await connection.execute(
          `INSERT INTO project_cases (project_id, case_code, case_number, created_at)
           VALUES (?, ?, ?, ?)`,
          [projectId, caseCode, i, now]
        );
      }
    }

    if (prefix) {
      const [cases] = await connection.execute(
        'SELECT id, case_number FROM project_cases WHERE project_id = ?',
        [projectId]
      );
      for (const c of cases) {
        await connection.execute(
          'UPDATE project_cases SET case_code = ? WHERE id = ?',
          [`${casePrefix}-${String(c.case_number).padStart(6, '0')}`, c.id]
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
        validation_objective,
        physician_instructions,
        start_date,
        deadline,
        priority,
        medical_department_id,
        specializations,
        developer_hourly_rate,
        platform_fee_percent,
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
      const feePercent = platform_fee_percent != null ? Number(platform_fee_percent) : 15;

      if (hourlyRate < baseHourlyRate) {
        await connection.rollback();
        return res.status(400).json({
          success: false,
          message: `Physician hourly rate cannot be lower than department base rate (${baseHourlyRate})`
        });
      }

      const now = new Date();

      // Only allow creating new projects (no updates in Step 1)
      if (project_id) {
        await connection.rollback();
        return res.status(400).json({
          success: false,
          message: 'Step 1 only allows creating new projects. Do not send project_id. Use the returned project_id for subsequent steps.'
        });
      }

      // Create new project
      const projectCode = `VP-${nanoid(8).toUpperCase()}`;

      const [result] = await connection.execute(
        `INSERT INTO validation_projects (
          project_code, project_title, internal_reference, description,
          validation_objective, physician_instructions,
          start_date, deadline, priority,
          developer_id, medical_department_id, base_hourly_rate, developer_hourly_rate,
          platform_fee_percent,
          physician_count, reserved_hours, physician_compensation, platform_fee_amount, total_estimated_cost,
          use_kasm, status, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          projectCode,
          project_title,
          internal_reference || null,
          description || null,
          validation_objective || null,
          physician_instructions || null,
          start_date || null,
          deadline || null,
          priority || 'normal',
          developerId,
          medical_department_id,
          baseHourlyRate,
          hourlyRate,
          feePercent,
          0,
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

      const projectId = result.insertId;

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
          platform_fee_percent: feePercent,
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
    try {
      const {
        total_cases,
        forms_per_case,
        physician_count,
        avg_form_minutes = 15 // Default 15 minutes per form
      } = req.body;

      // Validate required fields
      if (!total_cases || !forms_per_case || !physician_count) {
        return res.status(400).json({
          success: false,
          message: 'total_cases, forms_per_case, and physician_count are required'
        });
      }

      // Calculate metrics
      const totalForms = total_cases * forms_per_case;
      const totalWorkMinutes = totalForms * avg_form_minutes;
      const totalWorkHours = totalWorkMinutes / 60;
      const hoursPerPhysician = totalWorkHours / physician_count;
      const formsPerHour = 60 / avg_form_minutes;
      const maxFormsPerPhysician = hoursPerPhysician * formsPerHour;

      res.status(200).json({
        success: true,
        data: {
          hours_per_physician: parseFloat(hoursPerPhysician.toFixed(2)),
          forms_per_hour: parseFloat(formsPerHour.toFixed(2)),
          max_forms_per_physician: Math.floor(maxFormsPerPhysician),
          total_forms: totalForms,
          total_work_hours: parseFloat(totalWorkHours.toFixed(2)),
          calculation_note: `Based on ${avg_form_minutes} minutes average per form. Step 3 will recalculate using actual form times from mapped forms.`
        }
      });

    } catch (error) {
      next(error);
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
        hours_per_physician,
        forms_per_hour,
        max_forms_per_physician,
        independent_review_count,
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
        forms_per_case: vs.forms_per_case ?? forms_per_case ?? 1,
        hours_per_physician: vs.hours_per_physician ?? hours_per_physician ?? 0,
        forms_per_hour: vs.forms_per_hour ?? forms_per_hour ?? 0,
        max_forms_per_physician: vs.max_forms_per_physician ?? max_forms_per_physician ?? 0,
        independent_review_count: vs.independent_review_count ?? independent_review_count ?? 1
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
        'SELECT id, anonymized_case_id_prefix FROM validation_projects WHERE id = ? AND developer_id = ?',
        [project_id, developerId]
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

      // Auto-calculate volume metrics if not provided
      const avgFormMinutes = 15; // Default 15 minutes per form (Step 3 will use actual form times)
      const totalForms = (volume.total_cases || 0) * (volume.forms_per_case || 1);
      const totalWorkMinutes = totalForms * avgFormMinutes;
      const totalWorkHours = totalWorkMinutes / 60;
      const hoursPerPhysician = physician_count > 0 ? totalWorkHours / physician_count : 0;
      const formsPerHour = 60 / avgFormMinutes;
      const maxFormsPerPhysician = hoursPerPhysician * formsPerHour;

      await connection.execute(
        `INSERT INTO project_volume_settings (
           project_id, total_cases, forms_per_case, hours_per_physician,
           forms_per_hour, max_forms_per_physician, independent_review_count, created_at
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
         ON DUPLICATE KEY UPDATE
           total_cases = VALUES(total_cases),
           forms_per_case = VALUES(forms_per_case),
           hours_per_physician = VALUES(hours_per_physician),
           forms_per_hour = VALUES(forms_per_hour),
           max_forms_per_physician = VALUES(max_forms_per_physician),
           independent_review_count = VALUES(independent_review_count)`,
        [
          project_id,
          volume.total_cases || 0,
          volume.forms_per_case || 1,
          volume.hours_per_physician || hoursPerPhysician,
          volume.forms_per_hour || formsPerHour,
          volume.max_forms_per_physician || Math.floor(maxFormsPerPhysician),
          volume.independent_review_count || 1,
          now
        ]
      );

      console.log('Step 2: Auto-calculated metrics - hours_per_physician:', hoursPerPhysician, 'forms_per_hour:', formsPerHour, 'max_forms_per_physician:', Math.floor(maxFormsPerPhysician));

      await ValidationProjectController.syncProjectCases(
        connection,
        project_id,
        volume.total_cases,
        project[0].anonymized_case_id_prefix,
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
        kasm_workspace_reference,
        anonymized_case_id_prefix,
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

      if (!is_draft) {
        if (!kasm_workspace_url || !kasm_workspace_reference || !physician_access_expiry || !physician_login_instructions) {
          return res.status(400).json({
            success: false,
            message: 'Kasm workspace URL, workspace reference, physician access expiry and login instructions are required'
          });
        }
      }

      await connection.beginTransaction();

      const [project] = await connection.execute(
        `SELECT vp.id, pvs.forms_per_case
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

      const formsPerCase = Number(project[0].forms_per_case || 1);
      const now = new Date();
      const casePrefix = (anonymized_case_id_prefix && String(anonymized_case_id_prefix).trim()) || 'CASE';

      await connection.execute(
        `UPDATE validation_projects SET
          use_kasm = 1,
          kasm_workspace_url = ?,
          kasm_workspace_reference = ?,
          anonymized_case_id_prefix = ?,
          workspace_available_from = ?,
          workspace_available_until = ?,
          physician_access_expiry = ?,
          workspace_usage_guidelines = ?,
          physician_login_instructions = ?,
          technical_support_email = ?,
          updated_at = ?
        WHERE id = ?`,
        [
          kasm_workspace_url || null,
          kasm_workspace_reference || null,
          casePrefix,
          workspace_available_from || null,
          workspace_available_until || null,
          physician_access_expiry || null,
          workspace_usage_guidelines || null,
          physician_login_instructions || null,
          technical_support_email || null,
          now,
          project_id
        ]
      );

      const [cases] = await connection.execute(
        'SELECT id, case_number FROM project_cases WHERE project_id = ?',
        [project_id]
      );
      for (const c of cases) {
        await connection.execute(
          'UPDATE project_cases SET case_code = ? WHERE id = ?',
          [`${casePrefix}-${String(c.case_number).padStart(6, '0')}`, c.id]
        );
      }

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
        platform_fee_percent,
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
      const feePercent = platform_fee_percent != null ? Number(platform_fee_percent) : 15;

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
          platform_fee_percent = ?,
          updated_at = ?
        WHERE id = ?`,
        [hourlyRate, feePercent, now, project_id]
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
          platform_fee_percent: feePercent,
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
                pvs.total_cases
         FROM validation_projects vp
         LEFT JOIN project_volume_settings pvs ON pvs.project_id = vp.id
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
}

export default ValidationProjectController;
