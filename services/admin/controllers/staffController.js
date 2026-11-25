import Admin from '../models/Admin.js';
import AdminRoleAssignment from '../models/AdminRoleAssignment.js';
import bcrypt from 'bcrypt';
import { v4 as uuidv4 } from 'uuid';

class StaffController {
  static async listStaff(req, res, next) {
    try {
      const { page, limit, search, role_id, status } = req.query;
      const result = await Admin.listStaff({ page, limit, search, role_id, status });

      res.status(200).json({
        success: true,
        data: result
      });
    } catch (error) {
      next(error);
    }
  }

  static async getStaffDetails(req, res, next) {
    try {
      const { id } = req.params;
      const staff = await Admin.findById(id);

      if (!staff) {
        return res.status(404).json({
          success: false,
          message: 'Staff not found'
        });
      }

      const roles = await Admin.getRoles(id);
      const permissions = await Admin.getAllPermissions(id);

      if (staff.thumbnail) {
        const baseUrl = process.env.BASE_URL || 'http://localhost:3000';
        staff.thumbnail = `${baseUrl}${staff.thumbnail}`;
      }

      staff.roles = roles;
      staff.permissions = permissions;

      res.status(200).json({
        success: true,
        data: staff
      });
    } catch (error) {
      next(error);
    }
  }

  static async createStaff(req, res, next) {
    try {
      const {
        user_name,
        user_mname,
        user_lname,
        user_email,
        user_password,
        role_id
      } = req.body;
      const createdBy = req.user.id;

      const existing = await Admin.findByEmail(user_email);
      if (existing) {
        return res.status(400).json({
          success: false,
          message: 'Email already exists'
        });
      }

      const hashedPassword = await bcrypt.hash(user_password, 10);
      const userId = uuidv4();
      const rand_key = uuidv4();

      const adminId = await Admin.create({
        user_id: userId,
        user_name,
        user_mname,
        user_lname,
        user_email,
        user_password: hashedPassword,
        rand_key
      });

      if (role_id) {
        await AdminRoleAssignment.assign({
          admin_id: adminId,
          role_id,
          assigned_by: createdBy
        });
        await AdminRoleAssignment.setPrimaryRole(adminId, role_id);
      }

      const staff = await Admin.findById(adminId);
      if (staff.thumbnail) {
        const baseUrl = process.env.BASE_URL || 'http://localhost:3000';
        staff.thumbnail = `${baseUrl}${staff.thumbnail}`;
      }

      res.status(201).json({
        success: true,
        message: 'Staff created successfully',
        data: staff
      });
    } catch (error) {
      next(error);
    }
  }

  static async updateStaff(req, res, next) {
    try {
      const { id } = req.params;
      const { user_name, user_mname, user_lname, user_email, status } = req.body;

      const staff = await Admin.findById(id);
      if (!staff) {
        return res.status(404).json({
          success: false,
          message: 'Staff not found'
        });
      }

      if (user_email && user_email !== staff.user_email) {
        const existing = await Admin.findByEmail(user_email);
        if (existing) {
          return res.status(400).json({
            success: false,
            message: 'Email already exists'
          });
        }
      }

      await Admin.update(id, {
        user_name,
        user_mname,
        user_lname,
        user_email,
        status
      });

      const updatedStaff = await Admin.findById(id);
      if (updatedStaff.thumbnail) {
        const baseUrl = process.env.BASE_URL || 'http://localhost:3000';
        updatedStaff.thumbnail = `${baseUrl}${updatedStaff.thumbnail}`;
      }

      res.status(200).json({
        success: true,
        message: 'Staff updated successfully',
        data: updatedStaff
      });
    } catch (error) {
      next(error);
    }
  }

  static async deleteStaff(req, res, next) {
    try {
      const { id } = req.params;

      if (id === req.user.id) {
        return res.status(403).json({
          success: false,
          message: 'Cannot delete your own account'
        });
      }

      const staff = await Admin.findById(id);
      if (!staff) {
        return res.status(404).json({
          success: false,
          message: 'Staff not found'
        });
      }

      await Admin.update(id, { status: 3 });

      res.status(200).json({
        success: true,
        message: 'Staff deleted successfully'
      });
    } catch (error) {
      next(error);
    }
  }

  static async assignRole(req, res, next) {
    try {
      const { id } = req.params;
      const { role_id } = req.body;
      const assignedBy = req.user.id;

      const staff = await Admin.findById(id);
      if (!staff) {
        return res.status(404).json({
          success: false,
          message: 'Staff not found'
        });
      }

      await AdminRoleAssignment.removeAllForAdmin(id);
      await AdminRoleAssignment.assign({
        admin_id: id,
        role_id,
        assigned_by: assignedBy
      });
      await AdminRoleAssignment.setPrimaryRole(id, role_id);

      const updatedStaff = await Admin.findById(id);
      const roles = await Admin.getRoles(id);

      res.status(200).json({
        success: true,
        message: 'Role assigned successfully',
        data: {
          staff: updatedStaff,
          roles
        }
      });
    } catch (error) {
      next(error);
    }
  }

  static async getStaffPermissions(req, res, next) {
    try {
      const { id } = req.params;

      const staff = await Admin.findById(id);
      if (!staff) {
        return res.status(404).json({
          success: false,
          message: 'Staff not found'
        });
      }

      const permissions = await Admin.getAllPermissions(id);

      res.status(200).json({
        success: true,
        data: permissions
      });
    } catch (error) {
      next(error);
    }
  }
}

export default StaffController;
