import DocType from '../models/DocType.js';

class DocTypeController {
  static async list(req, res, next) {
    try {
      const { who_used, category, is_active } = req.query;
      const filters = {};

      if (who_used !== undefined) filters.who_used = parseInt(who_used);
      if (category !== undefined) filters.category = category;
      if (is_active !== undefined) filters.is_active = parseInt(is_active);

      const docTypes = await DocType.list(filters);

      res.status(200).json({
        success: true,
        data: docTypes,
      });
    } catch (error) {
      next(error);
    }
  }

  static async getById(req, res, next) {
    try {
      const { id } = req.params;
      const docType = await DocType.getByIdWithAllTemplates(id);

      if (!docType) {
        return res.status(404).json({
          success: false,
          message: 'Document type not found',
        });
      }

      res.status(200).json({
        success: true,
        data: docType,
      });
    } catch (error) {
      next(error);
    }
  }

  static async create(req, res, next) {
    try {
      const {
        name,
        description,
        category,
        who_used,
        is_active,
      } = req.body;

      const docTypeId = await DocType.create({
        name,
        description,
        category,
        who_used,
        is_active,
      });

      const createdDocType = await DocType.getById(docTypeId);

      res.status(201).json({
        success: true,
        message: 'Document type created successfully',
        data: createdDocType,
      });
    } catch (error) {
      next(error);
    }
  }

  static async update(req, res, next) {
    try {
      const { id } = req.params;
      const {
        name,
        description,
        category,
        who_used,
        is_active,
      } = req.body;

      const existingDocType = await DocType.getById(id);
      if (!existingDocType) {
        return res.status(404).json({
          success: false,
          message: 'Document type not found',
        });
      }

      await DocType.update(id, {
        name,
        description,
        category,
        who_used,
        is_active,
      });

      const updatedDocType = await DocType.getById(id);

      res.status(200).json({
        success: true,
        message: 'Document type updated successfully',
        data: updatedDocType,
      });
    } catch (error) {
      next(error);
    }
  }

  static async delete(req, res, next) {
    try {
      const { id } = req.params;

      const existingDocType = await DocType.getById(id);
      if (!existingDocType) {
        return res.status(404).json({
          success: false,
          message: 'Document type not found',
        });
      }

      await DocType.delete(id);

      res.status(200).json({
        success: true,
        message: 'Document type deleted successfully',
      });
    } catch (error) {
      next(error);
    }
  }
}

export default DocTypeController;
