import ProjectPhysician from '../../admin/models/ProjectPhysician.js';
import WorkspaceAccessLog from '../../admin/models/WorkspaceAccessLog.js';
import pool from '../../../config/database.js';

class ProjectPhysicianController {
  /**
   * List physicians for a project (developer's own project only)
   */
  static async listProjectPhysicians(req, res, next) {
    try {
      const developerId = req.user.id;
      const { project_id } = req.params;
      const { status } = req.query;

      // Verify project belongs to this developer
      const [project] = await pool.execute(
        'SELECT id FROM validation_projects WHERE id = ? AND developer_id = ?',
        [project_id, developerId]
      );

      if (!project.length) {
        return res.status(404).json({
          success: false,
          message: 'Project not found or you do not have access'
        });
      }

      const physicians = await ProjectPhysician.listByProjectSanitized(project_id, status);

      res.status(200).json({
        success: true,
        data: physicians
      });
    } catch (error) {
      next(error);
    }
  }

  /**
   * Approve a physician request (developer's own project only)
   */
  static async approvePhysician(req, res, next) {
    try {
      const developerId = req.user.id;
      const { project_id, physicianId } = req.params;

      // Verify project belongs to this developer
      const [project] = await pool.execute(
        'SELECT id FROM validation_projects WHERE id = ? AND developer_id = ?',
        [project_id, developerId]
      );

      if (!project.length) {
        return res.status(404).json({
          success: false,
          message: 'Project not found or you do not have access'
        });
      }

      const result = await ProjectPhysician.approve(project_id, physicianId, developerId, 'D');

      if (!result.success) {
        if (result.error === 'Physician cap reached') {
          return res.status(409).json({
            success: false,
            message: 'Cannot approve: physician cap for this project has been reached'
          });
        }
        return res.status(404).json({
          success: false,
          message: result.error || 'Failed to approve physician'
        });
      }

      res.status(200).json({
        success: true,
        message: 'Physician approved successfully',
        data: {
          project_id,
          physician_id: physicianId
        }
      });
    } catch (error) {
      next(error);
    }
  }

  /**
   * Reject a physician request (developer's own project only)
   */
  static async rejectPhysician(req, res, next) {
    try {
      const developerId = req.user.id;
      const { project_id, physicianId } = req.params;
      const { reason } = req.body;

      // Verify project belongs to this developer
      const [project] = await pool.execute(
        'SELECT id FROM validation_projects WHERE id = ? AND developer_id = ?',
        [project_id, developerId]
      );

      if (!project.length) {
        return res.status(404).json({
          success: false,
          message: 'Project not found or you do not have access'
        });
      }

      const updated = await ProjectPhysician.reject(project_id, physicianId, developerId, reason);

      if (!updated) {
        return res.status(404).json({
          success: false,
          message: 'Physician request not found'
        });
      }

      res.status(200).json({
        success: true,
        message: 'Physician request rejected',
        data: {
          project_id,
          physician_id: physicianId,
          reason
        }
      });
    } catch (error) {
      next(error);
    }
  }

  /**
   * Revoke a physician's access (developer's own project only)
   */
  static async revokePhysician(req, res, next) {
    try {
      const developerId = req.user.id;
      const { project_id, physicianId } = req.params;
      const { reason } = req.body;

      // Verify project belongs to this developer
      const [project] = await pool.execute(
        'SELECT id FROM validation_projects WHERE id = ? AND developer_id = ?',
        [project_id, developerId]
      );

      if (!project.length) {
        return res.status(404).json({
          success: false,
          message: 'Project not found or you do not have access'
        });
      }

      const updated = await ProjectPhysician.revoke(project_id, physicianId, developerId, reason);

      if (!updated) {
        return res.status(404).json({
          success: false,
          message: 'Physician access not found'
        });
      }

      // Log the revocation
      await WorkspaceAccessLog.log(
        project_id,
        'developer',
        developerId,
        'access_revoked',
        req.ip,
        req.get('user-agent')
      );

      res.status(200).json({
        success: true,
        message: 'Physician access revoked. Please rotate the Kasm cast key if needed.',
        data: {
          project_id,
          physician_id: physicianId,
          reason
        }
      });
    } catch (error) {
      next(error);
    }
  }
}

export default ProjectPhysicianController;
