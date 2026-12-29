import Payout from '../models/Payout.js';
import PhysicianCaseAssignment from '../models/PhysicianCaseAssignment.js';
import pool from '../../../config/database.js';

class PayoutController {
  // Request payout (Physician)
  static async requestPayout(req, res) {
    await PayoutController.handlePayoutRequest(req, res);
  }

  // Handle payout request
  static async handlePayoutRequest(req, res) {
    try {
      const { project_id } = req.params;
      const { id: user_id } = req.user;

      // Check if all cases in the project are completed for this physician
      const stats = await PhysicianCaseAssignment.getCompletionStats(
        user_id,
        project_id
      );

      if (stats.total_cases === 0) {
        return res.status(404).json({
          success: false,
          message: 'No cases found for this physician in this project',
        });
      }

      if (Number(stats.total_cases) !== Number(stats.completed_cases)) {
        return res.status(400).json({
          success: false,
          message: 'All cases in the project must be completed before requesting payout',
          data: stats,
        });
      }

      // Check if payout already exists for this project
      const [existingPayout] = await pool.execute(
        'SELECT id FROM payouts WHERE physician_id = ? AND project_id = ? AND is_active = 1',
        [user_id, project_id]
      );

      if (existingPayout.length > 0) {
        return res.status(400).json({
          success: false,
          message: 'Payout already requested for this project',
          data: { payout_id: existingPayout[0].id },
        });
      }

      // Get the physician's project assignment ID from project_physicians table
      const [projectAssignment] = await pool.execute(
        'SELECT id FROM project_physicians WHERE physician_id = ? AND project_id = ? AND record_status = 1',
        [user_id, project_id]
      );

      const assignmentId = projectAssignment.length > 0 ? projectAssignment[0].id : null;

      // Get rates from department and project
      const [rates] = await pool.execute(
        `SELECT
          md.physician_base_hourly_rate as physician_hourly_rate,
          md.base_hourly_rate as department_developer_rate,
          vp.developer_hourly_rate as project_developer_rate
         FROM physicians p
         JOIN physician_departments pd ON pd.physician_id = p.id AND pd.status = 1
         JOIN medical_departments md ON pd.medical_department_id = md.id
         JOIN validation_projects vp ON vp.id = ?
         WHERE p.id = ?`,
        [project_id, user_id]
      );

      if (rates.length === 0) {
        return res.status(400).json({
          success: false,
          message: 'Could not find rate information',
        });
      }

      const { physician_hourly_rate, project_developer_rate } = rates[0];

      // Calculate total hours from form templates (sum of estimated_completion_time)
      const [hoursResult] = await pool.execute(
        `SELECT SUM(ft.estimated_completion_time) as total_minutes
         FROM form_submissions fs
         JOIN form_templates ft ON fs.form_template_id = ft.id
         JOIN physician_case_assignments pca ON fs.physician_case_assignment_id = pca.id
         WHERE pca.physician_id = ? AND pca.project_id = ? AND fs.status = 1`,
        [user_id, project_id]
      );

      const totalMinutes = hoursResult[0].total_minutes || 0;
      const hoursWorked = totalMinutes / 60; // Convert to hours

      if (hoursWorked === 0) {
        return res.status(400).json({
          success: false,
          message: 'No completed forms found for this project',
        });
      }

      // Calculate amounts
      const physician_amount = hoursWorked * physician_hourly_rate;
      const developer_amount = hoursWorked * project_developer_rate;

      // Create payout record
      const payoutId = await Payout.create({
        assignment_id: assignmentId,
        physician_id: user_id,
        project_id: project_id,
        physician_hourly_rate,
        developer_hourly_rate: project_developer_rate,
        physician_amount,
        developer_amount,
        hours_worked: hoursWork,
        payout_method: 'internal_wallet',
        transaction_description: 'Physician Payout',
      });

      res.status(201).json({
        success: true,
        message: 'Payout requested successfully',
        data: {
          payout_id: payoutId,
          project_id: project_id,
          hours_worked: hoursWorked,
          hourly_rate: physician_hourly_rate,
          physician_amount: physician_amount,
          payout_status: 'pending',
        },
      });
    } catch (error) {
      console.error('Error requesting payout:', error);
      res.status(500).json({
        success: false,
        message: 'Failed to request payout',
        error: error.message,
      });
    }
  }

  // Approve payout (Admin/Developer)
  static async approvePayout(req, res) {
    try {
      const { id } = req.params;
      const { id: user_id, userType } = req.user;
      const { admin_notes } = req.body || {};

      const payout = await Payout.findById(id);
      if (!payout) {
        return res.status(404).json({
          success: false,
          message: 'Payout not found',
        });
      }

      // Check if already completed
      if (payout.payout_status === 'completed') {
        return res.status(400).json({
          success: false,
          message: 'Payout already completed',
        });
      }

      // If developer, check if they own the project
      if (userType === 'developer') {
        const [project] = await pool.execute(
          'SELECT developer_id FROM validation_projects WHERE id = ?',
          [payout.project_id]
        );

        if (project.length === 0 || project[0].developer_id !== user_id) {
          return res.status(403).json({
            success: false,
            message: 'You do not have permission to approve payouts for this project',
          });
        }
      }

      // Approve and credit wallet with physician_amount
      await Payout.approve(id, user_id, admin_notes, payout.physician_amount);

      res.status(200).json({
        success: true,
        message: 'Payout approved and credited to wallet successfully',
        data: {
          payout_id: id,
          physician_amount: payout.physician_amount,
          completed_at: new Date().toISOString(),
        },
      });
    } catch (error) {
      console.error('Error approving payout:', error);
      res.status(500).json({
        success: false,
        message: 'Failed to approve payout',
        error: error.message,
      });
    }
  }

  // Get all payouts (Admin/Developer)
  static async getPayouts(req, res) {
    try {
      const { payout_status, physician_id, project_id } = req.query;
      const { user_type } = req.user;

      const filters = {};
      if (payout_status) filters.payout_status = payout_status;
      if (physician_id) filters.physician_id = physician_id;
      if (project_id) filters.project_id = project_id;

      const payouts = await Payout.findAll(filters);

      // Sanitize data based on user type
      const sanitizedPayouts = payouts.map(p => {
        if (user_type === 'D') {
          // Developer sees only their rate and amount
          return {
            ...p,
            hourly_rate: p.developer_hourly_rate,
            physician_amount: p.developer_amount,
            physician_hourly_rate: undefined,
            admin_margin: undefined,
          };
        } else {
          // Admin sees everything
          return {
            ...p,
            admin_margin: p.developer_amount - p.physician_amount,
          };
        }
      });

      res.status(200).json({
        success: true,
        data: sanitizedPayouts,
      });
    } catch (error) {
      console.error('Error getting payouts:', error);
      res.status(500).json({
        success: false,
        message: 'Failed to get payouts',
        error: error.message,
      });
    }
  }

  // Get payout stats (Admin/Developer)
  static async getPayoutStats(req, res) {
    try {
      const { physician_id, project_id } = req.query;
      const { id: user_id, user_type } = req.user;

      const filters = {};
      if (physician_id) filters.physician_id = physician_id;

      // If developer, filter to only their projects
      if (user_type === 'D') {
        const [developerProjects] = await pool.execute(
          'SELECT id FROM validation_projects WHERE developer_id = ?',
          [user_id]
        );
        const projectIds = developerProjects.map(p => p.id);

        if (projectIds.length === 0) {
          return res.status(200).json({
            success: true,
            data: {
              total_payouts: 0,
              pending_payouts: 0,
              approved_payouts: 0,
              completed_payouts: 0,
              failed_payouts: 0,
              total_paid: 0,
            },
          });
        }

        if (project_id) {
          if (!projectIds.includes(parseInt(project_id))) {
            return res.status(403).json({
              success: false,
              message: 'You do not have permission to view stats for this project',
            });
          }
          filters.project_id = project_id;
        } else {
          filters.project_ids = projectIds;
        }
      } else if (project_id) {
        filters.project_id = project_id;
      }

      const stats = await Payout.getStats(filters);

      // Calculate separate stats based on user type
      if (user_type === 'D') {
        // Developer stats based on what they pay
        const developerStats = {
          total_payouts: stats.total_payouts,
          pending_payouts: stats.pending_payouts,
          approved_payouts: stats.approved_payouts,
          completed_payouts: stats.completed_payouts,
          failed_payouts: stats.failed_payouts,
          total_paid: stats.total_developer_paid || stats.total_paid, // Would need to calculate
        };
        res.status(200).json({
          success: true,
          data: developerStats,
        });
      } else {
        // Admin sees everything
        res.status(200).json({
          success: true,
          data: stats,
        });
      }
    } catch (error) {
      console.error('Error getting payout stats:', error);
      res.status(500).json({
        success: false,
        message: 'Failed to get payout stats',
        error: error.message,
      });
    }
  }

  // Get physician's payouts (Physician)
  static async getPhysicianPayouts(req, res) {
    try {
      const { user_id } = req.user;
      const { payout_status } = req.query;

      const filters = { physician_id: user_id };
      if (payout_status) filters.payout_status = payout_status;

      const payouts = await Payout.findAll(filters);

      res.status(200).json({
        success: true,
        data: payouts,
      });
    } catch (error) {
      console.error('Error getting physician payouts:', error);
      res.status(500).json({
        success: false,
        message: 'Failed to get physician payouts',
        error: error.message,
      });
    }
  }

  // Get physician's payout stats (Physician)
  static async getPhysicianPayoutStats(req, res) {
    try {
      const { id: user_id } = req.user;
      //console.log("user data:",req.user);

      if (!user_id) {
        return res.status(401).json({
          success: false,
          message: 'User not authenticated',
        });
      }

      const stats = await Payout.getStats({ physician_id: user_id });
      const balance = await Payout.getPhysicianBalance(user_id);

      res.status(200).json({
        success: true,
        data: {
          total_payouts: stats.total_payout || 0,
          pending_payouts: stats.pending_payouts || 0,
          approved_payouts: stats.approved_payouts || 0,
          completed_payouts: stats.completed_payouts || 0,
          failed_payouts: stats.failed_payouts || 0,
          total_paid: stats.total_paid || 0,
          total_earned: balance.total_earned,
          total_withdrawn: balance.total_withdrawn,
          current_balance: balance.current_balance,
        },
      });
    } catch (error) {
      console.error('Error getting physician payout stats:', error);
      res.status(500).json({
        success: false,
        message: 'Failed to get physician payout stats',
        error: error.message,
      });
    }
  }

  // Complete project and auto-payout (Admin/Developer)
  static async completeProjectAndPayout(req, res) {
    try {
      const { project_id, physician_id } = req.params;
      const { id: user_id, userType } = req.user;
      const { admin_notes } = req.body || {};

      // Check if developer owns the project
      if (userType === 'developer') {
        const [project] = await pool.execute(
          'SELECT developer_id FROM validation_projects WHERE id = ?',
          [project_id]
        );

        if (project.length === 0 || project[0].developer_id !== user_id) {
          return res.status(403).json({
            success: false,
            message: 'You do not have permission to complete payouts for this project',
          });
        }
      }

      // Check if all cases are approved for this physician on this project
      const PhysicianCaseAssignment = (await import('../models/PhysicianCaseAssignment.js')).default;
      const approvalStatus = await PhysicianCaseAssignment.areAllCasesApproved(physician_id, project_id);

      if (!approvalStatus.all_approved) {
        return res.status(400).json({
          success: false,
          message: 'Not all cases are approved yet',
          data: {
            total_cases: approvalStatus.total_cases,
            approved_cases: approvalStatus.approved_cases,
            remaining_cases: approvalStatus.total_cases - approvalStatus.approved_cases,
          },
        });
      }

      // Check if payout already exists for this physician and project
      const [existingPayout] = await pool.execute(
        'SELECT id FROM payouts WHERE physician_id = ? AND project_id = ? AND is_active = 1',
        [physician_id, project_id]
      );

      if (existingPayout.length > 0) {
        return res.status(400).json({
          success: false,
          message: 'Payout already exists for this physician on this project',
          data: { payout_id: existingPayout[0].id },
        });
      }

      // Get the physician's project assignment ID from project_physicians table
      const [projectAssignment] = await pool.execute(
        'SELECT id FROM project_physicians WHERE physician_id = ? AND project_id = ? AND record_status = 1',
        [physician_id, project_id]
      );

      const assignmentId = projectAssignment.length > 0 ? projectAssignment[0].id : null;

      // Get rates from department and project
      const [rates] = await pool.execute(
        `SELECT
          md.physician_base_hourly_rate as physician_hourly_rate,
          md.base_hourly_rate as department_developer_rate,
          vp.developer_hourly_rate as project_developer_rate
         FROM physicians p
         JOIN physician_departments pd ON pd.physician_id = p.id AND pd.status = 1
         JOIN medical_departments md ON pd.medical_department_id = md.id
         JOIN validation_projects vp ON vp.id = ?
         WHERE p.id = ?`,
        [project_id, physician_id]
      );

      if (rates.length === 0) {
        return res.status(400).json({
          success: false,
          message: 'Could not find rate information',
        });
      }

      const { physician_hourly_rate, project_developer_rate } = rates[0];

      // Calculate total hours from form templates (sum of estimated_completion_time)
      const [hoursResult] = await pool.execute(
        `SELECT SUM(ft.estimated_completion_time) as total_minutes
         FROM form_submissions fs
         JOIN form_templates ft ON fs.form_template_id = ft.id
         JOIN physician_case_assignments pca ON fs.physician_case_assignment_id = pca.id
         WHERE pca.physician_id = ? AND pca.project_id = ? AND fs.status = 1`,
        [physician_id, project_id]
      );

      const totalMinutes = hoursResult[0].total_minutes || 0;
      const hoursWorked = totalMinutes / 60; // Convert to hours

      if (hoursWorked === 0) {
        return res.status(400).json({
          success: false,
          message: 'No completed forms found for this project',
        });
      }

      // Calculate amounts
      const physician_amount = hoursWorked * physician_hourly_rate;
      const developer_amount = hoursWorked * project_developer_rate;

      // Create and approve payout in one transaction
      const payoutId = await Payout.createAndApprove(
        {
          assignment_id: assignmentId,
          physician_id: physician_id,
          project_id: project_id,
          physician_hourly_rate,
          developer_hourly_rate: project_developer_rate,
          physician_amount,
          developer_amount,
          hours_worked: hoursWorked,
          payout_method: 'internal_wallet',
          transaction_description: 'Physician Payout',
        },
        user_id
      );

      res.status(201).json({
        success: true,
        message: 'Project completed and payout processed successfully',
        data: {
          payout_id: payoutId,
          project_id: project_id,
          physician_id: physician_id,
          hours_worked: hoursWorked,
          physician_amount: physician_amount,
          payout_status: 'completed',
          completed_at: new Date().toISOString(),
        },
      });
    } catch (error) {
      console.error('Error completing project and processing payout:', error);
      res.status(500).json({
        success: false,
        message: 'Failed to complete project and process payout',
        error: error.message,
      });
    }
  }
}

export default PayoutController;
