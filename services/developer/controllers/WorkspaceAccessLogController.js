import WorkspaceAccessLog from '../../admin/models/WorkspaceAccessLog.js';
import pool from '../../../config/database.js';

class WorkspaceAccessLogController {
  /**
   * Get access logs for a project (developer's own project only)
   */
  static async getProjectLogs(req, res, next) {
    try {
      const developerId = req.user.id;
      const { project_id } = req.params;
      const { page = 1, limit = 100 } = req.query;
      const offset = (Number(page) - 1) * Number(limit);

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
   * Get statistics for a project (developer's own project only)
   */
  static async getProjectStats(req, res, next) {
    try {
      const developerId = req.user.id;
      const { project_id } = req.params;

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
