import AdminPermission from '../models/AdminPermission.js';

class PermissionController {
  static async listPermissions(req, res, next) {
    try {
      const permissions = await AdminPermission.findAll();

      res.status(200).json({
        success: true,
        data: permissions
      });
    } catch (error) {
      next(error);
    }
  }

  static async getPermissionDetails(req, res, next) {
    try {
      const { id } = req.params;
      const permission = await AdminPermission.findById(id);

      if (!permission) {
        return res.status(404).json({
          success: false,
          message: 'Permission not found'
        });
      }

      res.status(200).json({
        success: true,
        data: permission
      });
    } catch (error) {
      next(error);
    }
  }

  static async createPermission(req, res, next) {
    try {
      const { name, display_name, description } = req.body;

      const existing = await AdminPermission.findByName(name);
      if (existing) {
        return res.status(400).json({
          success: false,
          message: 'Permission with this name already exists'
        });
      }

      const permissionId = await AdminPermission.create({
        name,
        display_name,
        description
      });

      const permission = await AdminPermission.findById(permissionId);

      res.status(201).json({
        success: true,
        message: 'Permission created successfully',
        data: permission
      });
    } catch (error) {
      next(error);
    }
  }

  static async updatePermission(req, res, next) {
    try {
      const { id } = req.params;
      const { name, display_name, description } = req.body;

      const permission = await AdminPermission.findById(id);
      if (!permission) {
        return res.status(404).json({
          success: false,
          message: 'Permission not found'
        });
      }

      if (name && name !== permission.name) {
        const existing = await AdminPermission.findByName(name);
        if (existing) {
          return res.status(400).json({
            success: false,
            message: 'Permission with this name already exists'
          });
        }
      }

      await AdminPermission.update(id, {
        name,
        display_name,
        description
      });

      const updatedPermission = await AdminPermission.findById(id);

      res.status(200).json({
        success: true,
        message: 'Permission updated successfully',
        data: updatedPermission
      });
    } catch (error) {
      next(error);
    }
  }

  static async deletePermission(req, res, next) {
    try {
      const { id } = req.params;

      const permission = await AdminPermission.findById(id);
      if (!permission) {
        return res.status(404).json({
          success: false,
          message: 'Permission not found'
        });
      }

      await AdminPermission.delete(id);

      res.status(200).json({
        success: true,
        message: 'Permission deleted successfully'
      });
    } catch (error) {
      next(error);
    }
  }
}

export default PermissionController;
