import PhysicianCaseAssignment from '../../shared/models/PhysicianCaseAssignment.js';
import FormSubmission from '../../admin/models/FormSubmission.js';
import FormSubmissionData from '../../admin/models/FormSubmissionData.js';
import pool from '../../../config/database.js';
import { v4 as uuidv4 } from 'uuid';

class PhysicianCaseAssignmentController {
  // Submit form for a case
  static async submitForm(req, res) {
    await PhysicianCaseAssignmentController.handleFormSubmission(req, res, 'submitted');
  }

  // Handle form submission (internal method)
  static async handleFormSubmission(req, res, status = 'submitted') {
    try {
      const { id } = req.params;
      const { id: user_id, user_type = 'P' } = req.user;
      const { form_template_id, form_data } = req.body;

      const assignment = await PhysicianCaseAssignment.findById(id);
      if (!assignment) {
        return res.status(404).json({
          success: false,
          message: 'Case assignment not found',
        });
      }

      // Verify ownership
      if (assignment.physician_id !== user_id) {
        return res.status(403).json({
          success: false,
          message: 'You do not have permission to access this assignment',
        });
      }

      // Get total forms assigned to this case
      const [totalFormsResult] = await pool.execute(
        `SELECT COUNT(*) as total_forms
         FROM project_case_form_mapping
         WHERE case_id = ?`,
        [assignment.case_id]
      );
      const totalForms = totalFormsResult[0].total_forms;

      // Get number of forms already submitted for this assignment
      const [submittedFormsResult] = await pool.execute(
        `SELECT COUNT(DISTINCT form_template_id) as submitted_forms
         FROM form_submissions
         WHERE physician_case_assignment_id = ? AND status = 1`,
        [id]
      );
      const submittedForms = submittedFormsResult[0].submitted_forms;

      // Determine status: first submit = in_progress, check if all forms done = submitted
      let newStatus = assignment.status;
      if (assignment.status === 'assigned') {
        newStatus = 'in_progress'; // First form submit, mark as in_progress
      } else if (assignment.status === 'in_progress') {
        newStatus = 'in_progress'; // Continue as in_progress
      } else {
        newStatus = assignment.status; // Keep existing status if already submitted/under_review
      }

      // Auto-submit if all forms are completed
      if (submittedForms + 1 >= totalForms && totalForms > 0) {
        newStatus = 'submitted';
      }

      // Check if submission already exists for this assignment + form_template_id
      const [existingSubmission] = await pool.execute(
        `SELECT id FROM form_submissions
         WHERE physician_case_assignment_id = ? AND form_template_id = ? AND status = 1`,
        [id, form_template_id]
      );

      let submissionId;
      if (existingSubmission.length > 0) {
        // Update existing submission
        submissionId = existingSubmission[0].id;
        await FormSubmission.update(submissionId, {
          submitted_at: new Date(),
          updated_at: new Date(),
        });
      } else {
        // Create new submission
        try {
          submissionId = await FormSubmission.create({
            form_template_id,
            submitted_by_user_type: user_type,
            submitted_by_user_id: user_id,
            department_id: null,
            category_id: null,
            project_id: assignment.project_id,
            case_id: assignment.case_id,
            physician_case_assignment_id: id,
            assignment_uuid: assignment.assignment_uuid,
            submission_status: 'submitted',
          });
        } catch (createError) {
          console.error('Error creating form submission:', createError);
          return res.status(500).json({
            success: false,
            message: 'Failed to create form submission',
            error: createError.message,
          });
        }

        if (!submissionId) {
          return res.status(500).json({
            success: false,
            message: 'Failed to create form submission - no ID returned',
          });
        }
      }

      // Create/update form submission data (one record per field)
      if (form_data && Object.keys(form_data).length > 0) {
        for (const [fieldName, value] of Object.entries(form_data)) {
          try {
            // Look up field_id and field_type from field_name and form_template_id
            const [fieldResult] = await pool.execute(
              `SELECT id, field_type FROM form_fields
               WHERE form_template_id = ? AND field_name = ?`,
              [form_template_id, fieldName]
            );

            if (fieldResult.length === 0) {
              console.warn(`Field ${fieldName} not found for form_template_id ${form_template_id}`);
              continue;
            }

            const fieldId = fieldResult[0].id;
            const fieldType = fieldResult[0].field_type;

            // Determine which column to use based on field_type
            let textValue = null;
            let numberValue = null;
            let dateValue = null;
            let fileUrl = null;
            let arrayValue = null;

            if (fieldType === 'text' || fieldType === 'textarea') {
              // Always store as text, even if number was provided (e.g., phone numbers)
              textValue = value != null ? String(value) : null;
            } else if (fieldType === 'number') {
              numberValue = value != null ? Number(value) : null;
            } else if (fieldType === 'date') {
              // Convert date from DD/MM/YYYY to YYYY-MM-DD for MySQL
              if (value) {
                const dateStr = String(value);
                // Check if format is DD/MM/YYYY
                if (dateStr.includes('/')) {
                  const parts = dateStr.split('/');
                  if (parts.length === 3) {
                    // DD/MM/YYYY -> YYYY-MM-DD
                    dateValue = `${parts[2]}-${parts[1]}-${parts[0]}`;
                  } else {
                    dateValue = dateStr; // Try as-is
                  }
                } else if (dateStr.includes('-')) {
                  // Already in YYYY-MM-DD or similar format
                  dateValue = dateStr;
                } else {
                  dateValue = dateStr; // Try as-is
                }
              }
            } else if (fieldType === 'file') {
              fileUrl = value || null;
            } else if (fieldType === 'array' || fieldType === 'multiselect') {
              arrayValue = Array.isArray(value) ? JSON.stringify(value) : (value ? JSON.stringify([value]) : null);
            }

            // Use upsert to update existing or create new
            await FormSubmissionData.upsert(submissionId, fieldId, {
              text_value: textValue,
              number_value: numberValue,
              date_value: dateValue,
              file_url: fileUrl,
              array_value: arrayValue,
            });
          } catch (dataError) {
            console.error('Error creating form submission data:', dataError);
            return res.status(500).json({
              success: false,
              message: 'Failed to create form submission data',
              error: dataError.message,
            });
          }
        }
      }

      // Update assignment status
      try {
        await PhysicianCaseAssignment.updateStatus(id, newStatus);
      } catch (updateError) {
        console.error('Error updating assignment status:', updateError);
        return res.status(500).json({
          success: false,
          message: 'Failed to update assignment status',
          error: updateError.message,
        });
      }

      res.status(200).json({
        success: true,
        message: 'Form submitted successfully',
        data: {
          submission_id: submissionId,
          assignment_id: id,
          status: newStatus,
          submitted_at: new Date().toISOString(),
        },
      });
    } catch (error) {
      console.error('Error submitting form:', error);
      res.status(500).json({
        success: false,
        message: 'Failed to submit form',
        error: error.message,
      });
    }
  }

  // Get submitted form data for an assignment
  static async getAssignmentFormData(req, res) {
    try {
      const { id } = req.params;
      const { id: user_id } = req.user;

      const assignment = await PhysicianCaseAssignment.findById(id);
      if (!assignment) {
        return res.status(404).json({
          success: false,
          message: 'Case assignment not found',
        });
      }

      // Verify ownership
      if (assignment.physician_id !== user_id) {
        return res.status(403).json({
          success: false,
          message: 'You do not have permission to access this assignment',
        });
      }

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

      res.status(200).json({
        success: true,
        data: {
          assignment_id: id,
          case_id: assignment.case_id,
          case_code: assignment.case_code,
          status: assignment.status,
          clarification_requests: assignment.clarification_requests
            ? (typeof assignment.clarification_requests === 'string'
              ? JSON.parse(assignment.clarification_requests)
              : assignment.clarification_requests)
            : null,
          submissions: submissionsWithData,
        },
      });
    } catch (error) {
      console.error('Error getting assignment form data:', error);
      res.status(500).json({
        success: false,
        message: 'Failed to get assignment form data',
        error: error.message,
      });
    }
  }

  // Respond to clarification (Physician)
  static async respondClarification(req, res) {
    try {
      const { id } = req.params;
      const { id: user_id } = req.user;
      const { response } = req.body;

      const assignment = await PhysicianCaseAssignment.findById(id);
      if (!assignment) {
        return res.status(404).json({
          success: false,
          message: 'Case assignment not found',
        });
      }

      // Verify ownership
      if (assignment.physician_id !== user_id) {
        return res.status(403).json({
          success: false,
          message: 'You do not have permission to access this assignment',
        });
      }

      // Update clarification_requests with response
      const currentRequests = assignment.clarification_requests
        ? (typeof assignment.clarification_requests === 'string' ? JSON.parse(assignment.clarification_requests) : assignment.clarification_requests)
        : [];
      const updatedRequests = currentRequests.map((req) => ({
        ...req,
        response,
        responded_at: new Date().toISOString(),
      }));

      await PhysicianCaseAssignment.updateStatus(id, 'submitted', {
        clarification_requests: JSON.stringify(updatedRequests),
      });

      res.status(200).json({
        success: true,
        message: 'Clarification response submitted successfully',
        data: {
          assignment_id: id,
          status: 'submitted',
        },
      });
    } catch (error) {
      console.error('Error responding to clarification:', error);
      res.status(500).json({
        success: false,
        message: 'Failed to respond to clarification',
        error: error.message,
      });
    }
  }

  // Get physician's cases for a project
  static async getPhysicianCases(req, res) {
    try {
      const { id: user_id } = req.user;
      const { project_id } = req.params;

      // Get project data
      const [project] = await pool.execute(
        `SELECT vp.id, vp.project_code, vp.project_title, vp.description, vp.validation_objective,
                vp.workspace_available_from, vp.workspace_available_until, vp.physician_access_expiry,
                vp.use_kasm, dm.user_name as developer_name
         FROM validation_projects vp
         JOIN developer_mst dm ON vp.developer_id = dm.id
         WHERE vp.id = ?`,
        [project_id]
      );

      const cases = await PhysicianCaseAssignment.findByPhysicianAndProject(
        user_id,
        project_id
      );

      // Sanitize response - only return what physicians need
      const sanitizedCases = cases.map(c => ({
        id: c.id,
        assignment_uuid: c.assignment_uuid,
        case_id: c.case_id,
        case_code: c.case_code,
        case_number: c.case_number,
        status: c.status,
        assigned_at: c.assigned_at,
        started_at: c.started_at,
        submitted_at: c.submitted_at,
        completed_at: c.completed_at,
        reviewer_comments: c.reviewer_comments,
      }));

      res.status(200).json({
        success: true,
        data: {
          project: project[0] || null,
          cases: sanitizedCases,
        },
      });
    } catch (error) {
      console.error('Error getting physician cases:', error);
      res.status(500).json({
        success: false,
        message: 'Failed to get physician cases',
        error: error.message,
      });
    }
  }

  // Get completion status for a project
  static async getCompletionStatus(req, res) {
    try {
      const { id: user_id } = req.user;
      const { project_id } = req.params;

      const stats = await PhysicianCaseAssignment.getCompletionStats(
        user_id,
        project_id
      );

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
      console.error('Error getting completion status:', error);
      res.status(500).json({
        success: false,
        message: 'Failed to get completion status',
        error: error.message,
      });
    }
  }
}

export default PhysicianCaseAssignmentController;
