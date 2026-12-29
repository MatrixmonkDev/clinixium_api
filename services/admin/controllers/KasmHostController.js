import KasmHost from '../models/KasmHost.js';
import WorkspaceAccessLog from '../models/WorkspaceAccessLog.js';

class KasmHostController {
  /**
   * List Kasm hosts with optional status filter
   */
  static async listHosts(req, res, next) {
    try {
      const { status, page = 1, limit = 50 } = req.query;
      const offset = (Number(page) - 1) * Number(limit);

      const hosts = await KasmHost.list(status, Number(limit), offset);

      res.status(200).json({
        success: true,
        data: {
          hosts,
          pagination: {
            page: Number(page),
            limit: Number(limit)
          }
        }
      });
    } catch (error) {
      next(error);
    }
  }

  /**
   * Get a single Kasm host by ID
   */
  static async getHost(req, res, next) {
    try {
      const { host_id } = req.params;

      const host = await KasmHost.findById(host_id);

      if (!host) {
        return res.status(404).json({
          success: false,
          message: 'Kasm host not found'
        });
      }

      res.status(200).json({
        success: true,
        data: host
      });
    } catch (error) {
      next(error);
    }
  }

  /**
   * Approve or reject a Kasm host
   */
  static async updateHostStatus(req, res, next) {
    try {
      const adminId = req.user.id;
      const { host_id } = req.params;
      const { status, reason, project_id } = req.body;

      if (!status || !['approved', 'rejected', 'disabled'].includes(status)) {
        return res.status(400).json({
          success: false,
          message: 'Invalid status. Must be: approved, rejected, or disabled'
        });
      }

      const updated = await KasmHost.updateStatus(host_id, status, adminId, reason);

      if (!updated) {
        return res.status(404).json({
          success: false,
          message: 'Kasm host not found'
        });
      }

      // Log the host approval/rejection/disabling
      if (status === 'approved' || status === 'rejected' || status === 'disabled') {
        const host = await KasmHost.findById(host_id);
        if (host) {
          let eventType;
          if (status === 'approved') {
            eventType = 'host_approved';
          } else if (status === 'rejected') {
            eventType = 'link_denied'; // Using link_denied since we can't add host_rejected to database
          } else {
            eventType = 'access_revoked'; // Using access_revoked for disabled
          }

          await WorkspaceAccessLog.log(
            project_id || null, // Use provided project_id, or null if not specified
            'admin',
            adminId,
            eventType,
            req.ip,
            req.get('user-agent')
          );
        }
      }

      res.status(200).json({
        success: true,
        message: `Kasm host ${status} successfully`,
        data: {
          host_id,
          status,
          reason,
          project_id: project_id || null
        }
      });
    } catch (error) {
      next(error);
    }
  }

  /**
   * Get hosts for a specific developer
   */
  static async getDeveloperHosts(req, res, next) {
    try {
      const { developer_id } = req.params;

      const hosts = await KasmHost.getByDeveloperId(developer_id);

      res.status(200).json({
        success: true,
        data: hosts
      });
    } catch (error) {
      next(error);
    }
  }
}

export default KasmHostController;
