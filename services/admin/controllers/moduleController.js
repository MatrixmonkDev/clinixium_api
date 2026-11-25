import AdminModule from '../models/AdminModule.js';

class ModuleController {
  static async listModules(req, res, next) {
    try {
      const modules = await AdminModule.findAll();

      res.status(200).json({
        success: true,
        data: modules
      });
    } catch (error) {
      next(error);
    }
  }

  static async getModuleDetails(req, res, next) {
    try {
      const { id } = req.params;
      const module = await AdminModule.findById(id);

      if (!module) {
        return res.status(404).json({
          success: false,
          message: 'Module not found'
        });
      }

      res.status(200).json({
        success: true,
        data: module
      });
    } catch (error) {
      next(error);
    }
  }

  static async createModule(req, res, next) {
    try {
      const { name, display_name, description, icon, sort_order } = req.body;

      const existing = await AdminModule.findByName(name);
      if (existing) {
        return res.status(400).json({
          success: false,
          message: 'Module with this name already exists'
        });
      }

      const moduleId = await AdminModule.create({
        name,
        display_name,
        description,
        icon,
        sort_order
      });

      const module = await AdminModule.findById(moduleId);

      res.status(201).json({
        success: true,
        message: 'Module created successfully',
        data: module
      });
    } catch (error) {
      next(error);
    }
  }

  static async updateModule(req, res, next) {
    try {
      const { id } = req.params;
      const { name, display_name, description, icon, sort_order } = req.body;

      const module = await AdminModule.findById(id);
      if (!module) {
        return res.status(404).json({
          success: false,
          message: 'Module not found'
        });
      }

      if (name && name !== module.name) {
        const existing = await AdminModule.findByName(name);
        if (existing) {
          return res.status(400).json({
            success: false,
            message: 'Module with this name already exists'
          });
        }
      }

      await AdminModule.update(id, {
        name,
        display_name,
        description,
        icon,
        sort_order
      });

      const updatedModule = await AdminModule.findById(id);

      res.status(200).json({
        success: true,
        message: 'Module updated successfully',
        data: updatedModule
      });
    } catch (error) {
      next(error);
    }
  }

  static async deleteModule(req, res, next) {
    try {
      const { id } = req.params;

      const module = await AdminModule.findById(id);
      if (!module) {
        return res.status(404).json({
          success: false,
          message: 'Module not found'
        });
      }

      await AdminModule.delete(id);

      res.status(200).json({
        success: true,
        message: 'Module deleted successfully'
      });
    } catch (error) {
      next(error);
    }
  }
}

export default ModuleController;
