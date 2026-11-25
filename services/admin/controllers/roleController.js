import AdminRole from '../models/AdminRole.js';
import RoleModulePermission from '../models/RoleModulePermission.js';
import AdminRoleAssignment from '../models/AdminRoleAssignment.js';

class RoleController {
  static async listRoles(req, res, next) {
    try {
      const { is_system } = req.query;
      const filters = { is_system: is_system !== undefined ? parseInt(is_system) : undefined };
      const roles = await AdminRole.findAll(filters);

      for (const role of roles) {
        role.user_count = await AdminRole.getUserCount(role.id);
      }

      res.status(200).json({
        success: true,
        data: roles
      });
    } catch (error) {
      next(error);
    }
  }

  static async getRoleDetails(req, res, next) {
    try {
      const { id } = req.params;
      const role = await AdminRole.findById(id);

      if (!role) {
        return res.status(404).json({
          success: false,
          message: 'Role not found'
        });
      }

      role.permissions = await AdminRole.getPermissions(id);
      role.user_count = await AdminRole.getUserCount(id);

      res.status(200).json({
        success: true,
        data: role
      });
    } catch (error) {
      next(error);
    }
  }

  static async createRole(req, res, next) {
    try {
      const { name, description, is_system } = req.body;
      const createdBy = req.user.id;

      const existing = await AdminRole.findByName(name);
      if (existing) {
        return res.status(400).json({
          success: false,
          message: 'Role with this name already exists'
        });
      }

      const roleId = await AdminRole.create({
        name,
        description,
        is_system: is_system || 0,
        created_by: createdBy
      });

      const role = await AdminRole.findById(roleId);

      res.status(201).json({
        success: true,
        message: 'Role created successfully',
        data: role
      });
    } catch (error) {
      next(error);
    }
  }

  static async updateRole(req, res, next) {
    try {
      const { id } = req.params;
      const { name, description } = req.body;

      const role = await AdminRole.findById(id);
      if (!role) {
        return res.status(404).json({
          success: false,
          message: 'Role not found'
        });
      }

      if (role.is_system) {
        return res.status(403).json({
          success: false,
          message: 'Cannot modify system roles'
        });
      }

      if (name && name !== role.name) {
        const existing = await AdminRole.findByName(name);
        if (existing) {
          return res.status(400).json({
            success: false,
            message: 'Role with this name already exists'
          });
        }
      }

      await AdminRole.update(id, { name, description });

      const updatedRole = await AdminRole.findById(id);

      res.status(200).json({
        success: true,
        message: 'Role updated successfully',
        data: updatedRole
      });
    } catch (error) {
      next(error);
    }
  }

  static async deleteRole(req, res, next) {
    try {
      const { id } = req.params;

      const role = await AdminRole.findById(id);
      if (!role) {
        return res.status(404).json({
          success: false,
          message: 'Role not found'
        });
      }

      if (role.is_system) {
        return res.status(403).json({
          success: false,
          message: 'Cannot delete system roles'
        });
      }

      const userCount = await AdminRole.getUserCount(id);
      if (userCount > 0) {
        return res.status(400).json({
          success: false,
          message: 'Cannot delete role with assigned users'
        });
      }

      await AdminRole.delete(id);

      res.status(200).json({
        success: true,
        message: 'Role deleted successfully'
      });
    } catch (error) {
      next(error);
    }
  }

  static async duplicateRole(req, res, next) {
    try {
      const { id } = req.params;
      const { name } = req.body;
      const createdBy = req.user.id;

      const sourceRole = await AdminRole.findById(id);
      if (!sourceRole) {
        return res.status(404).json({
          success: false,
          message: 'Role not found'
        });
      }

      const newRoleName = name || `${sourceRole.name} (Copy)`;
      const existing = await AdminRole.findByName(newRoleName);
      if (existing) {
        return res.status(400).json({
          success: false,
          message: 'Role with this name already exists'
        });
      }

      const newRoleId = await AdminRole.create({
        name: newRoleName,
        description: sourceRole.description,
        is_system: 0,
        created_by: createdBy
      });

      const permissions = await RoleModulePermission.getRolePermissions(id);
      for (const perm of permissions) {
        await RoleModulePermission.assign({
          role_id: newRoleId,
          module_id: perm.module_id,
          permission_id: perm.permission_id,
          created_by: createdBy
        });
      }

      const newRole = await AdminRole.findById(newRoleId);

      res.status(201).json({
        success: true,
        message: 'Role duplicated successfully',
        data: newRole
      });
    } catch (error) {
      next(error);
    }
  }

  static async updateRolePermissions(req, res, next) {
    try {
      const { id } = req.params;
      const { modules } = req.body;
      const createdBy = req.user.id;

      const role = await AdminRole.findById(id);
      if (!role) {
        return res.status(404).json({
          success: false,
          message: 'Role not found'
        });
      }

      const modulePermissions = [];
      for (const module of modules) {
        for (const permissionName of module.permissions) {
          modulePermissions.push({
            module_id: module.module_id,
            permission_id: permissionName
          });
        }
      }

      await RoleModulePermission.removeAllForRole(id);

      for (const mp of modulePermissions) {
        await RoleModulePermission.assign({
          role_id: id,
          module_id: mp.module_id,
          permission_id: mp.permission_id,
          created_by: createdBy
        });
      }

      const updatedPermissions = await RoleModulePermission.getRolePermissions(id);

      res.status(200).json({
        success: true,
        message: 'Role permissions updated successfully',
        data: updatedPermissions
      });
    } catch (error) {
      next(error);
    }
  }
}

export default RoleController;
