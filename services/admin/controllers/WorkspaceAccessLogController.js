import WorkspaceAccessLog from '../models/WorkspaceAccessLog.js';

class WorkspaceAccessLogController {
  /**
   * Get access logs for a project
   */
  static async getProjectLogs(req, res, next) {
    try {
      const { project_id } = req.params;
      const { page = 1, limit = 100 } = req.query;
      const offset = (Number(page) - 1) * Number(limit);

      const logs = await WorkspaceAccessLog.getByProject(project_id, Number(limit), offset);

      res.status(200).json({
        success: true,
        data: {
          logs,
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
   * Get all access logs (including host approvals)
   */
  static async getAllLogs(req, res, next) {
    try {
      const { page = 1, limit = 100 } = req.query;
      const offset = (Number(page) - 1) * Number(limit);

      const logs = await WorkspaceAccessLog.getAll(Number(limit), offset);

      res.status(200).json({
        success: true,
        data: {
          logs,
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
   * Get access logs for a user
   */
  static async getUserLogs(req, res, next) {
    try {
      const { user_type, user_id } = req.params;
      const { page = 1, limit = 100 } = req.query;
      const offset = (Number(page) - 1) * Number(limit);

      if (!['developer', 'physician', 'admin'].includes(user_type)) {
        return res.status(400).json({
          success: false,
          message: 'Invalid user type. Must be: developer, physician, or admin'
        });
      }

      const logs = await WorkspaceAccessLog.getByUser(user_type, user_id, Number(limit), offset);

      res.status(200).json({
        success: true,
        data: {
          logs,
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
   * Get statistics for a project
   */
  static async getProjectStats(req, res, next) {
    try {
      const { project_id } = req.params;

      const stats = await WorkspaceAccessLog.getProjectStats(project_id);

      res.status(200).json({
        success: true,
        data: stats
      });
    } catch (error) {
      next(error);
    }
  }
}

export default WorkspaceAccessLogController;
