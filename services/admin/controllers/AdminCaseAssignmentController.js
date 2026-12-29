import PhysicianCaseAssignment from '../../shared/models/PhysicianCaseAssignment.js';
import pool from '../../../config/database.js';
import PDFDocument from 'pdfkit';

class AdminCaseAssignmentController {
  // Review physician submission (Admin/Developer only)
  static async reviewSubmission(req, res) {
    try {
      const { id } = req.params;
      const { status, reviewer_comments } = req.body || {};
      const { id: reviewer_id, userType } = req.user;

      if (!status) {
        return res.status(400).json({
          success: false,
          message: 'Status is required in request body',
        });
      }

      const assignment = await PhysicianCaseAssignment.findById(id);
      if (!assignment) {
        return res.status(404).json({
          success: false,
          message: 'Case assignment not found',
        });
      }

      // If developer, check if they own the project
      if (userType === 'developer') {
        const [project] = await pool.execute(
          'SELECT developer_id FROM validation_projects WHERE id = ?',
          [assignment.project_id]
        );

        if (project.length === 0 || project[0].developer_id !== reviewer_id) {
          return res.status(403).json({
            success: false,
            message: 'You do not have permission to review cases for this project',
          });
        }
      }

      // Update status
      let finalStatus = status;
      if (status === 'approved') {
        finalStatus = 'completed';
      }

      await PhysicianCaseAssignment.updateStatus(id, finalStatus, {
        reviewer_comments,
      });

      // Map assignment status to submission status for form_submissions table
      let submissionStatus = status;
      if (status === 'approved') {
        submissionStatus = 'approved';
      } else if (status === 'rejected') {
        submissionStatus = 'rejected';
      } else if (status === 'completed') {
        submissionStatus = 'approved';
      }

      // Also update form_submissions table with reviewer info
      await pool.execute(
        `UPDATE form_submissions
         SET reviewed_by_user_id = ?,
             reviewed_at = NOW(),
             review_notes = ?,
             submission_status = ?
         WHERE physician_case_assignment_id = ? AND status = 1`,
        [reviewer_id, reviewer_comments || null, submissionStatus, id]
      );

      res.status(200).json({
        success: true,
        message: `Submission ${finalStatus} successfully`,
        data: {
          assignment_id: id,
          status: finalStatus,
          reviewed_at: new Date().toISOString(),
        },
      });
    } catch (error) {
      console.error('Error reviewing submission:', error);
      res.status(500).json({
        success: false,
        message: 'Failed to review submission',
        error: error.message,
      });
    }
  }

  // Request clarification (Admin/Developer only)
  static async requestClarification(req, res) {
    try {
      const { id } = req.params;
      const { clarification_requests } = req.body || {};
      const { id: reviewer_id, userType } = req.user;

      if (!clarification_requests || !Array.isArray(clarification_requests)) {
        return res.status(400).json({
          success: false,
          message: 'clarification_requests array is required in request body',
        });
      }

      const assignment = await PhysicianCaseAssignment.findById(id);
      if (!assignment) {
        return res.status(404).json({
          success: false,
          message: 'Case assignment not found',
        });
      }

      // If developer, check if they own the project
      if (userType === 'developer') {
        const [project] = await pool.execute(
          'SELECT developer_id FROM validation_projects WHERE id = ?',
          [assignment.project_id]
        );

        if (project.length === 0 || project[0].developer_id !== reviewer_id) {
          return res.status(403).json({
            success: false,
            message: 'You do not have permission to request clarification for this project',
          });
        }
      }

      await PhysicianCaseAssignment.updateStatus(id, 'clarification_requested', {
        clarification_requests: JSON.stringify(clarification_requests),
      });

      res.status(200).json({
        success: true,
        message: 'Clarification requested successfully',
        data: {
          assignment_id: id,
          status: 'clarification_requested',
        },
      });
    } catch (error) {
      console.error('Error requesting clarification:', error);
      res.status(500).json({
        success: false,
        message: 'Failed to request clarification',
        error: error.message,
      });
    }
  }

  // Get physician assignment with submitted data (Admin/Developer only)
  static async getAssignmentData(req, res) {
    try {
      const { id } = req.params;
      const { id: user_id, userType } = req.user;

      // Get assignment details
      const assignment = await PhysicianCaseAssignment.findById(id);
      //console.log("assignement:",assignment);
      if (!assignment) {
        return res.status(404).json({
          success: false,
          message: 'Case assignment not found',
        });
      }

      // If developer, check if they own the project
      if (userType === 'developer') {
        const [project] = await pool.execute(
          'SELECT developer_id FROM validation_projects WHERE id = ?',
          [assignment.project_id]
        );

        if (project.length === 0 || project[0].developer_id !== user_id) {
          return res.status(403).json({
            success: false,
            message: 'You do not have permission to view data for this project',
          });
        }
      }

      // Get physician details
      const [physician] = await pool.execute(
        `SELECT id, email, first_name, last_name, anonymous_name FROM physicians WHERE id = ?`,
        [assignment.physician_id]
      );

      // Get case details
      const [caseData] = await pool.execute(
        `SELECT id, case_code, case_number FROM project_cases WHERE id = ?`,
        [assignment.case_id]
      );

      // Get form submissions for this assignment
      const [submissions] = await pool.execute(
        `SELECT fs.*, ft.title as form_title, ft.description as form_description
         FROM form_submissions fs
         JOIN form_templates ft ON fs.form_template_id = ft.id
         WHERE fs.physician_case_assignment_id = ? AND fs.status = 1`,
        [id]
      );

      // Get form submission data for each submission
      const submissionsWithData = await Promise.all(
        submissions.map(async (submission) => {
          const [data] = await pool.execute(
            `SELECT fsd.*, ff.field_label, ff.field_name, ff.field_type
             FROM form_submission_data fsd
             LEFT JOIN form_fields ff ON fsd.form_field_id = ff.id
             WHERE fsd.form_submission_id = ?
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
              array_value: d.array_value ? JSON.parse(d.array_value) : null,
            })),
          };
        })
      );

      res.status(200).json({
        success: true,
        data: {
          assignment: {
            id: assignment.id,
            assignment_uuid: assignment.assignment_uuid,
            status: assignment.status,
            assigned_at: assignment.assigned_at,
            started_at: assignment.started_at,
            submitted_at: assignment.submitted_at,
            completed_at: assignment.completed_at,
            reviewer_comments: assignment.reviewer_comments,
            clarification_requests: assignment.clarification_requests ? (typeof assignment.clarification_requests === 'string' ? JSON.parse(assignment.clarification_requests) : assignment.clarification_requests) : null,
          },
          physician: physician[0] || null,
          case: caseData[0] || null,
          submissions: submissionsWithData,
        },
      });
    } catch (error) {
      console.error('Error getting assignment data:', error);
      res.status(500).json({
        success: false,
        message: 'Failed to get assignment data',
        error: error.message,
      });
    }
  }

  // Get all assignments for a project (Admin/Developer only)
  static async getProjectAssignments(req, res) {
    try {
      const { project_id } = req.params;
      const { id: user_id, userType } = req.user;

      // If developer, check if they own the project
      if (userType === 'developer') {
        const [project] = await pool.execute(
          'SELECT developer_id FROM validation_projects WHERE id = ?',
          [project_id]
        );

        if (project.length === 0 || project[0].developer_id !== user_id) {
          return res.status(403).json({
            success: false,
            message: 'You do not have permission to view assignments for this project',
          });
        }
      }

      // Get all assignments for the project with physician and case details
      const [assignments] = await pool.execute(
        `SELECT
          pca.*,
          p.email as physician_email,
          p.first_name as physician_first_name,
          p.last_name as physician_last_name,
          p.anonymous_name,
          pc.case_code,
          pc.case_number
         FROM physician_case_assignments pca
         JOIN physicians p ON pca.physician_id = p.id
         JOIN project_cases pc ON pca.case_id = pc.id
         WHERE pca.project_id = ? AND pca.is_active = 1
         ORDER BY pc.sort_order ASC, pca.assigned_at ASC`,
        [project_id]
      );

      res.status(200).json({
        success: true,
        data: assignments.map(a => ({
          id: a.id,
          assignment_uuid: a.assignment_uuid,
          status: a.status,
          physician_id: a.physician_id,
          physician_email: a.physician_email,
          physician_name: `${a.physician_first_name} ${a.physician_last_name}`,
          anonymous_name: a.anonymous_name,
          case_id: a.case_id,
          case_code: a.case_code,
          case_number: a.case_number,
          assigned_at: a.assigned_at,
          started_at: a.started_at,
          submitted_at: a.submitted_at,
          completed_at: a.completed_at,
          reviewer_comments: a.reviewer_comments,
        })),
      });
    } catch (error) {
      console.error('Error getting project assignments:', error);
      res.status(500).json({
        success: false,
        message: 'Failed to get project assignments',
        error: error.message,
      });
    }
  }

  // Get all physicians' submissions for a specific case (Admin/Developer only)
  static async getCaseSubmissions(req, res) {
    try {
      const { case_id } = req.params;
      const { id: user_id, userType } = req.user;

      // Get case details first to get project_id
      const [caseData] = await pool.execute(
        `SELECT id, case_code, case_number, project_id FROM project_cases WHERE id = ?`,
        [case_id]
      );

      if (caseData.length === 0) {
        return res.status(404).json({
          success: false,
          message: 'Case not found',
        });
      }

      // If developer, check if they own the project
      if (userType === 'developer') {
        const [project] = await pool.execute(
          'SELECT developer_id FROM validation_projects WHERE id = ?',
          [caseData[0].project_id]
        );

        if (project.length === 0 || project[0].developer_id !== user_id) {
          return res.status(403).json({
            success: false,
            message: 'You do not have permission to view submissions for this project',
          });
        }
      }

      // Get all assignments for this case
      const [assignments] = await pool.execute(
        `SELECT
          pca.*,
          p.email as physician_email,
          p.first_name as physician_first_name,
          p.last_name as physician_last_name,
          p.anonymous_name
         FROM physician_case_assignments pca
         JOIN physicians p ON pca.physician_id = p.id
         WHERE pca.case_id = ? AND pca.is_active = 1
         ORDER BY pca.assigned_at ASC`,
        [case_id]
      );

      // Get submissions for each assignment
      const assignmentsWithSubmissions = await Promise.all(
        assignments.map(async (assignment) => {
          const [submissions] = await pool.execute(
            `SELECT fs.*, ft.title as form_title, ft.description as form_description
             FROM form_submissions fs
             JOIN form_templates ft ON fs.form_template_id = ft.id
             WHERE fs.physician_case_assignment_id = ? AND fs.status = 1`,
            [assignment.id]
          );

          const submissionsWithData = await Promise.all(
            submissions.map(async (submission) => {
              const [data] = await pool.execute(
                `SELECT fsd.*, ff.field_label, ff.field_name, ff.field_type
                 FROM form_submission_data fsd
                 LEFT JOIN form_fields ff ON fsd.form_field_id = ff.id
                 WHERE fsd.form_submission_id = ?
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
                  array_value: d.array_value ? JSON.parse(d.array_value) : null,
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

      res.status(200).json({
        success: true,
        data: {
          case: caseData[0] || null,
          total_physicians: assignments.length,
          assignments: assignmentsWithSubmissions,
        },
      });
    } catch (error) {
      console.error('Error getting case submissions:', error);
      res.status(500).json({
        success: false,
        message: 'Failed to get case submissions',
        error: error.message,
      });
    }
  }

  // Get comprehensive project data with cases, assignments, and form submissions (Admin/Developer only)
  static async getProjectComprehensiveData(req, res) {
    try {
      const { project_id } = req.params;
      const { id: user_id, userType } = req.user;

      // If developer, check if they own the project
      if (userType === 'developer') {
        const [project] = await pool.execute(
          'SELECT developer_id FROM validation_projects WHERE id = ?',
          [project_id]
        );

        if (project.length === 0 || project[0].developer_id !== user_id) {
          return res.status(403).json({
            success: false,
            message: 'You do not have permission to view data for this project',
          });
        }
      }

      // Get project details
      const [project] = await pool.execute(
        `SELECT id, project_code, project_title, description, validation_objective,
                workspace_available_from, workspace_available_until, physician_access_expiry,
                status, use_kasm, kasm_workspace_url
         FROM validation_projects
         WHERE id = ?`,
        [project_id]
      );

      if (project.length === 0) {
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
          project: project[0],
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

  // Get physician completion status for a project (Admin/Developer only)
  static async getPhysicianCompletionStatus(req, res) {
    try {
      const { project_id, physicianId } = req.params;
      const { id: user_id, userType } = req.user;

      // If developer, check if they own the project
      if (userType === 'developer') {
        const [project] = await pool.execute(
          'SELECT developer_id FROM validation_projects WHERE id = ?',
          [project_id]
        );

        if (project.length === 0 || project[0].developer_id !== user_id) {
          return res.status(403).json({
            success: false,
            message: 'You do not have permission to view data for this project',
          });
        }
      }

      // Verify the physician exists
      const [physician] = await pool.execute(
        'SELECT id, first_name, last_name, email FROM physicians WHERE id = ?',
        [physicianId]
      );

      if (physician.length === 0) {
        return res.status(404).json({
          success: false,
          message: 'Physician not found',
        });
      }

      // Get completion stats using the existing model method
      const stats = await PhysicianCaseAssignment.getCompletionStats(physicianId, project_id);

      // Convert to numbers (MySQL returns strings for COUNT/SUM)
      const totalCases = Number(stats.total_cases || 0);
      const completedCases = Number(stats.completed_cases || 0);
      const submittedCases = Number(stats.submitted_cases || 0);
      const inProgressCases = Number(stats.in_progress_cases || 0);
      const underReviewCases = Number(stats.under_review_cases || 0);
      const assignedCases = Number(stats.assigned_cases || 0);

      const isComplete = totalCases > 0 && totalCases === completedCases;

      res.status(200).json({
        success: true,
        data: {
          physician: {
            id: physician[0].id,
            first_name: physician[0].first_name,
            last_name: physician[0].last_name,
            email: physician[0].email,
          },
          project_id: parseInt(project_id),
          total_cases: totalCases,
          completed_cases: completedCases,
          submitted_cases: submittedCases,
          in_progress_cases: inProgressCases,
          under_review_cases: underReviewCases,
          assigned_cases: assignedCases,
          is_complete: isComplete,
        },
      });
    } catch (error) {
      console.error('Error getting physician completion status:', error);
      res.status(500).json({
        success: false,
        message: 'Failed to get physician completion status',
        error: error.message,
      });
    }
  }

  // Generate PDF report for physician project (Admin/Developer only)
  static async generatePhysicianReport(req, res) {
    try {
      const { project_id, physicianId } = req.params;
      const { id: user_id, userType } = req.user;

      // If developer, check if they own the project
      if (userType === 'developer') {
        const [project] = await pool.execute(
          'SELECT developer_id FROM validation_projects WHERE id = ?',
          [project_id]
        );

        if (project.length === 0 || project[0].developer_id !== user_id) {
          return res.status(403).json({
            success: false,
            message: 'You do not have permission to generate reports for this project',
          });
        }
      }

      // Get physician data
      const [physician] = await pool.execute(
        'SELECT * FROM physicians WHERE id = ?',
        [physicianId]
      );

      if (physician.length === 0) {
        return res.status(404).json({
          success: false,
          message: 'Physician not found',
        });
      }

      // Get project data
      const [project] = await pool.execute(
        'SELECT * FROM validation_projects WHERE id = ?',
        [project_id]
      );

      if (project.length === 0) {
        return res.status(404).json({
          success: false,
          message: 'Project not found',
        });
      }

      // Get physician's primary department
      const [department] = await pool.execute(
        `SELECT md.name as department_name
         FROM physician_departments pd
         JOIN medical_departments md ON pd.medical_department_id = md.id
         WHERE pd.physician_id = ? AND pd.is_primary = 1 AND pd.status = 1
         LIMIT 1`,
        [physicianId]
      );

      // Get all case assignments for this physician on this project
      const [assignments] = await pool.execute(
        `SELECT pca.*, pc.case_code, pc.case_number
         FROM physician_case_assignments pca
         JOIN project_cases pc ON pca.case_id = pc.id
         WHERE pca.physician_id = ? AND pca.project_id = ? AND pca.is_active = 1
         ORDER BY pc.sort_order ASC`,
        [physicianId, project_id]
      );

      // Get form submissions for each assignment
      const assignmentsWithForms = await Promise.all(
        assignments.map(async (assignment) => {
          const [submissions] = await pool.execute(
            `SELECT fs.*, ft.title as form_title, ft.description as form_description
             FROM form_submissions fs
             JOIN form_templates ft ON fs.form_template_id = ft.id
             WHERE fs.physician_case_assignment_id = ? AND fs.status = 1`,
            [assignment.id]
          );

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
            case_code: assignment.case_code,
            case_number: assignment.case_number,
            status: assignment.status,
            submissions: submissionsWithData,
          };
        })
      );

      // Generate PDF
      const doc = new PDFDocument({ margin: 50, size: 'A4' });
      const filename = `physician_report_${project[0].project_code}_${physicianId}_${Date.now()}.pdf`;

      // Set response headers
      res.setHeader('Content-Type', 'application/pdf');
      res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);

      // Pipe PDF to response
      doc.pipe(res);

      // Helper function for text wrapping
      const wrapText = (text, maxWidth) => {
        return doc.widthOfString(text) > maxWidth ? doc.wrapText(text, { width: maxWidth }) : text;
      };

      // Title
      doc.fontSize(20).font('Helvetica-Bold').text('Physician Project Report', { align: 'center' });
      doc.moveDown();

      // Project Information
      doc.fontSize(14).font('Helvetica-Bold').text('Project Information');
      doc.fontSize(10).font('Helvetica');
      doc.text(`Project Code: ${project[0].project_code}`);
      doc.text(`Project Title: ${project[0].project_title}`);
      doc.text(`Description: ${project[0].description || 'N/A'}`);
      doc.moveDown();

      // Physician Information
      doc.fontSize(14).font('Helvetica-Bold').text('Physician Information');
      doc.fontSize(10).font('Helvetica');

      if (userType === 'admin') {
        doc.text(`Name: ${physician[0].first_name} ${physician[0].last_name}`);
        doc.text(`Email: ${physician[0].email}`);
      } else {
        doc.text(`Anonymous Name: ${physician[0].anonymous_name || 'N/A'}`);
        doc.text(`Department: ${department[0]?.department_name || 'N/A'}`);
      }

      doc.text(`Department: ${department[0]?.department_name || 'N/A'}`);
      doc.moveDown();

      // Summary
      doc.fontSize(14).font('Helvetica-Bold').text('Summary');
      doc.fontSize(10).font('Helvetica');
      doc.text(`Total Cases: ${assignments.length}`);
      doc.text(`Completed Cases: ${assignments.filter(a => a.status === 'completed').length}`);
      doc.moveDown();

      // Case Details
      doc.fontSize(14).font('Helvetica-Bold').text('Case Details');

      assignmentsWithForms.forEach((assignment, index) => {
        if (index > 0) {
          doc.addPage();
        }

        doc.fontSize(12).font('Helvetica-Bold').text(`Case ${index + 1}: ${assignment.case_code}`);
        doc.fontSize(10).font('Helvetica');
        doc.text(`Case Number: ${assignment.case_number}`);
        doc.text(`Status: ${assignment.status}`);
        doc.moveDown();

        if (assignment.submissions.length > 0) {
          assignment.submissions.forEach((submission, subIndex) => {
            doc.fontSize(11).font('Helvetica-Bold').text(`Form ${subIndex + 1}: ${submission.form_title}`);
            doc.fontSize(9).font('Helvetica');
            doc.text(`Description: ${submission.form_description || 'N/A'}`);
            doc.text(`Status: ${submission.submission_status}`);
            doc.text(`Submitted At: ${submission.submitted_at ? new Date(submission.submitted_at).toLocaleString() : 'N/A'}`);
            doc.moveDown();

            if (submission.form_data.length > 0) {
              doc.fontSize(10).font('Helvetica-Bold').text('Form Data:');
              doc.fontSize(9).font('Helvetica');

              submission.form_data.forEach((field) => {
                let value = field.text_value;
                if (field.number_value !== null && field.number_value !== undefined) {
                  value = field.number_value;
                } else if (field.date_value) {
                  value = field.date_value;
                } else if (field.file_url) {
                  value = `[File: ${field.file_url}]`;
                } else if (field.array_value) {
                  value = Array.isArray(field.array_value) ? field.array_value.join(', ') : field.array_value;
                }

                doc.text(`${field.field_label || field.field_name}: ${value || 'N/A'}`);
              });
              doc.moveDown();
            }
          });
        } else {
          doc.fontSize(9).font('Helvetica').text('No form submissions for this case');
          doc.moveDown();
        }
      });

      // Footer
      doc.fontSize(8).font('Helvetica').text(
        `Generated on ${new Date().toLocaleString()} by ${userType}`,
        { align: 'center' }
      );

      doc.end();
    } catch (error) {
      console.error('Error generating physician report:', error);
      res.status(500).json({
        success: false,
        message: 'Failed to generate physician report',
        error: error.message,
      });
    }
  }
}

export default AdminCaseAssignmentController;
