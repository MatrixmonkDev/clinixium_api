import MedicalDepartment from '../../admin/models/MedicalDepartment.js';
import MedicalCategory from '../../admin/models/MedicalCategory.js';
import PracticeSetting from '../../admin/models/PracticeSetting.js';
import ImagingModality from '../../admin/models/ImagingModality.js';
import AIAnnotationExperience from '../../admin/models/AIAnnotationExperience.js';
import pool from '../../../config/database.js';

class OptionsController {
  static async getCountries(req, res, next) {
    try {
      const query = 'SELECT * FROM country_codes WHERE status = 1 ORDER BY name ASC';
      const [rows] = await pool.execute(query);

      res.status(200).json({
        success: true,
        data: rows,
      });
    } catch (error) {
      next(error);
    }
  }

  static async getTimezones(req, res, next) {
    try {
      const query = 'SELECT * FROM timezones WHERE status = 1 ORDER BY name ASC';
      const [rows] = await pool.execute(query);

      res.status(200).json({
        success: true,
        data: rows,
      });
    } catch (error) {
      next(error);
    }
  }

  static async getDepartments(req, res, next) {
    try {
      const departments = await MedicalDepartment.findAll();

      res.status(200).json({
        success: true,
        data: departments,
      });
    } catch (error) {
      next(error);
    }
  }

  static async getCategories(req, res, next) {
    try {
      const categories = await MedicalCategory.findAll();

      res.status(200).json({
        success: true,
        data: categories,
      });
    } catch (error) {
      next(error);
    }
  }

  static async getCategoriesByDepartment(req, res, next) {
    try {
      const { departmentId } = req.params;
      const categories = await MedicalCategory.findByDepartment(departmentId);

      res.status(200).json({
        success: true,
        data: categories,
      });
    } catch (error) {
      next(error);
    }
  }

  static async getSubSpecialties(req, res, next) {
    try {
      const categories = await MedicalCategory.findByParentId(null);

      res.status(200).json({
        success: true,
        data: categories,
      });
    } catch (error) {
      next(error);
    }
  }

  static async getCategoryChildren(req, res, next) {
    try {
      const { parentId } = req.params;
      const children = await MedicalCategory.findChildren(parentId);

      res.status(200).json({
        success: true,
        data: children,
      });
    } catch (error) {
      next(error);
    }
  }

  static async getCategoryChildrenByParentIds(req, res, next) {
    try {
      const { parentIds } = req.query; // Comma-separated parent IDs

      if (!parentIds) {
        return res.status(400).json({
          success: false,
          message: 'parentIds query parameter is required',
        });
      }

      const parentIdArray = parentIds.split(',').map(id => parseInt(id.trim()));

      const query = `
        SELECT 
          mc.*,
          parent.name as parent_name
        FROM medical_categories mc
        LEFT JOIN medical_categories parent ON mc.parent_id = parent.id
        WHERE mc.parent_id IN (${parentIdArray.map(() => '?').join(',')}) 
          AND mc.is_active = 1 AND mc.status = 1
        ORDER BY mc.name ASC
      `;

      const [rows] = await pool.execute(query, parentIdArray);

      res.status(200).json({
        success: true,
        data: rows,
      });
    } catch (error) {
      next(error);
    }
  }

  static async getPracticeSettings(req, res, next) {
    try {
      const settings = await PracticeSetting.findAll();

      res.status(200).json({
        success: true,
        data: settings,
      });
    } catch (error) {
      next(error);
    }
  }

  static async getImagingModalities(req, res, next) {
    try {
      const modalities = await ImagingModality.findAll();

      res.status(200).json({
        success: true,
        data: modalities,
      });
    } catch (error) {
      next(error);
    }
  }

  static async getAIExperiences(req, res, next) {
    try {
      const experiences = await AIAnnotationExperience.findAll();

      res.status(200).json({
        success: true,
        data: experiences,
      });
    } catch (error) {
      next(error);
    }
  }

  static async getDocTypes(req, res, next) {
    try {
      const { who_used, category, is_active } = req.query;
      let query = 'SELECT * FROM doc_types WHERE status = 1';
      const params = [];

      if (who_used !== undefined) {
        query += ' AND who_used = ?';
        params.push(who_used);
      }

      if (category !== undefined) {
        query += ' AND category = ?';
        params.push(category);
      }

      if (is_active !== undefined) {
        query += ' AND is_active = ?';
        params.push(is_active);
      }

      query += ' ORDER BY name ASC';

      const [rows] = await pool.execute(query, params);

      res.status(200).json({
        success: true,
        data: rows,
      });
    } catch (error) {
      next(error);
    }
  }

  static async getDocTypeDetail(req, res, next) {
    try {
      const { id } = req.params;

      // Get doc type details
      const [docType] = await pool.execute(
        'SELECT * FROM doc_types WHERE id = ? AND status = 1',
        [id]
      );

      if (!docType[0]) {
        return res.status(404).json({
          success: false,
          message: 'Document type not found',
        });
      }

      // Get current agreement template if exists
      const [template] = await pool.execute(
        `SELECT * FROM agreement_templates
         WHERE doc_type_id = ? AND is_current = 1 AND status = 1
         ORDER BY created_at DESC LIMIT 1`,
        [id]
      );

      res.status(200).json({
        success: true,
        data: {
          ...docType[0],
          agreement_template: template[0] || null,
        },
      });
    } catch (error) {
      next(error);
    }
  }
}

export default OptionsController;
