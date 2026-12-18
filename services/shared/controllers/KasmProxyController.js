import pool from '../../../config/database.js';
import KasmProxyService from '../../physicians/services/KasmProxyService.js';
import WorkspaceAccessLog from '../../admin/models/WorkspaceAccessLog.js';

class KasmProxyController {
  /**
   * Proxy endpoint for Kasm workspace access
   * Validates token and redirects to Kasm URL
   */
  static async getKasmProxy(req, res, next) {
    try {
      const { token } = req.query;
      const ip = req.ip;
      const userAgent = req.get('user-agent');

      if (!token) {
        return res.status(400).json({
          success: false,
          message: 'Token is required'
        });
      }

      // Validate token with IP and user-agent binding
      const tokenData = await KasmProxyService.validateToken(token, ip, userAgent);

      if (!tokenData) {
        return res.status(403).json({
          success: false,
          message: 'Invalid or expired token'
        });
      }

      const { physicianId, projectId } = tokenData;

      // Verify physician is still approved for the project
      const [access] = await pool.execute(
        `SELECT * FROM project_physicians
         WHERE project_id = ? AND physician_id = ? 
         AND status = 'approved' AND record_status = 1`,
        [projectId, physicianId]
      );

      if (!access.length) {
        // Log denial
        await WorkspaceAccessLog.log(projectId, 'physician', physicianId, 'link_denied', ip, userAgent);
        return res.status(403).json({
          success: false,
          message: 'Access denied'
        });
      }

      // Verify physician account is still active
      const [physician] = await pool.execute(
        `SELECT id, is_approved, status, locked_until
         FROM physicians
         WHERE id = ?`,
        [physicianId]
      );

      if (!physician.length || !physician[0].is_approved || physician[0].status !== 1) {
        // Revoke tokens
        await KasmProxyService.revokePhysicianTokens(physicianId, projectId);
        return res.status(403).json({
          success: false,
          message: 'Physician account not approved'
        });
      }

      if (physician[0].locked_until && new Date(physician[0].locked_until) > new Date()) {
        return res.status(403).json({
          success: false,
          message: 'Physician account is locked'
        });
      }

      // Verify project is still published
      const [project] = await pool.execute(
        `SELECT vp.kasm_workspace_url, vp.workspace_available_from, vp.workspace_available_until, 
                vp.physician_access_expiry, vp.status as project_status
         FROM validation_projects vp
         WHERE vp.id = ?`,
        [projectId]
      );

      if (!project.length || project[0].project_status !== 'published') {
        return res.status(403).json({
          success: false,
          message: 'Project is not published'
        });
      }

      if (!project[0].kasm_workspace_url) {
        return res.status(403).json({
          success: false,
          message: 'Project does not have a workspace URL'
        });
      }

      // Check date/time windows
      const now = new Date();
      const nowDate = new Date(now.toISOString().split('T')[0]);
      const workspaceFrom = new Date(project[0].workspace_available_from);
      const workspaceUntil = new Date(project[0].workspace_available_until);
      const accessExpiry = new Date(project[0].physician_access_expiry);

      if (nowDate < workspaceFrom || nowDate > workspaceUntil) {
        return res.status(403).json({
          success: false,
          message: 'Workspace is not available at this time'
        });
      }

      if (nowDate > accessExpiry) {
        return res.status(403).json({
          success: false,
          message: 'Your access to this project has expired'
        });
      }

      // Log successful access
      await WorkspaceAccessLog.log(projectId, 'physician', physicianId, 'link_issued', ip, userAgent);

      // Redirect to Kasm URL
      res.redirect(project[0].kasm_workspace_url);
    } catch (error) {
      next(error);
    }
  }
}

export default KasmProxyController;
