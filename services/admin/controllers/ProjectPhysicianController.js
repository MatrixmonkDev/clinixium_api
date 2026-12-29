import ProjectPhysician from '../models/ProjectPhysician.js';
import WorkspaceAccessLog from '../models/WorkspaceAccessLog.js';

class ProjectPhysicianController {
  /**
   * List physicians for a project
   */
  static async listProjectPhysicians(req, res, next) {
    try {
      const { project_id } = req.params;
      const { status } = req.query;

      const physicians = await ProjectPhysician.listByProject(project_id, status);

      res.status(200).json({
        success: true,
        data: physicians
      });
    } catch (error) {
      next(error);
    }
  }

  /**
   * Approve a physician request
   */
  static async approvePhysician(req, res, next) {
    try {
      const { id: adminId, userType } = req.user;
      const { project_id, physicianId } = req.params;

      // Convert userType to database format (admin -> A, developer -> D)
      const reviewerUserType = userType === 'admin' ? 'A' : 'D';
      const result = await ProjectPhysician.approve(project_id, physicianId, adminId, reviewerUserType);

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

      // Log the approval
      await WorkspaceAccessLog.log(
        project_id,
        userType,
        adminId,
        'physician_approved',
        req.ip,
        req.get('user-agent')
      );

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
   * Reject a physician request
   */
  static async rejectPhysician(req, res, next) {
    try {
      const { id: adminId, userType } = req.user;
      const { project_id, physicianId } = req.params;
      const { reason } = req.body;

      const updated = await ProjectPhysician.reject(project_id, physicianId, adminId, userType, reason);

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
   * Revoke a physician's access
   */
  static async revokePhysician(req, res, next) {
    try {
      const { id: adminId, userType } = req.user;
      const { project_id, physicianId } = req.params;
      const { reason } = req.body;

      const updated = await ProjectPhysician.revoke(project_id, physicianId, adminId, userType, reason);

      if (!updated) {
        return res.status(404).json({
          success: false,
          message: 'Physician access not found'
        });
      }

      // Log the revocation
      await WorkspaceAccessLog.log(
        project_id,
        userType,
        adminId,
        'access_revoked',
        req.ip,
        req.get('user-agent')
      );

      res.status(200).json({
        success: true,
        message: 'Physician access revoked. Developer has been notified to rotate the Kasm cast key.',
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
