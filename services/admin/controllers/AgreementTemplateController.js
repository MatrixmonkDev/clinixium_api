import AgreementTemplate from '../models/AgreementTemplate.js';

class AgreementTemplateController {
  static async list(req, res, next) {
    try {
      const { doc_type_id, is_current } = req.query;
      const filters = {};

      if (doc_type_id !== undefined) filters.doc_type_id = parseInt(doc_type_id);
      if (is_current !== undefined) filters.is_current = parseInt(is_current);

      const templates = await AgreementTemplate.list(filters);

      res.status(200).json({
        success: true,
        data: templates,
      });
    } catch (error) {
      next(error);
    }
  }

  static async getById(req, res, next) {
    try {
      const { id } = req.params;
      const template = await AgreementTemplate.getById(id);

      if (!template) {
        return res.status(404).json({
          success: false,
          message: 'Agreement template not found',
        });
      }

      res.status(200).json({
        success: true,
        data: template,
      });
    } catch (error) {
      next(error);
    }
  }

  static async create(req, res, next) {
    try {
      const adminId = req.user.id;
      const {
        doc_type_id,
        title,
        content,
        version,
        effective_date,
      } = req.body;

      const templateId = await AgreementTemplate.create({
        doc_type_id,
        title,
        content,
        version,
        effective_date,
        created_by: adminId,
      });

      const createdTemplate = await AgreementTemplate.getById(templateId);

      res.status(201).json({
        success: true,
        message: 'Agreement template created successfully',
        data: createdTemplate,
      });
    } catch (error) {
      next(error);
    }
  }

  static async update(req, res, next) {
    try {
      const adminId = req.user.id;
      const { id } = req.params;
      const {
        title,
        content,
        version,
        effective_date,
        is_current,
      } = req.body;

      const existingTemplate = await AgreementTemplate.getById(id);
      if (!existingTemplate) {
        return res.status(404).json({
          success: false,
          message: 'Agreement template not found',
        });
      }

      await AgreementTemplate.update(id, {
        title,
        content,
        version,
        effective_date,
        is_current,
        updated_by: adminId,
      });

      const updatedTemplate = await AgreementTemplate.getById(id);

      res.status(200).json({
        success: true,
        message: 'Agreement template updated successfully',
        data: updatedTemplate,
      });
    } catch (error) {
      next(error);
    }
  }

  static async delete(req, res, next) {
    try {
      const { id } = req.params;

      const existingTemplate = await AgreementTemplate.getById(id);
      if (!existingTemplate) {
        return res.status(404).json({
          success: false,
          message: 'Agreement template not found',
        });
      }

      await AgreementTemplate.delete(id);

      res.status(200).json({
        success: true,
        message: 'Agreement template deleted successfully',
      });
    } catch (error) {
      next(error);
    }
  }
}

export default AgreementTemplateController;
