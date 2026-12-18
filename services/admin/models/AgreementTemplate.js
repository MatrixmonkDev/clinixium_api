import pool from '../../../config/database.js';
import { getCurrentTimestampString } from '../../../utils/timestamp.js';

class AgreementTemplate {
  static async list(filters = {}) {
    const { doc_type_id, is_current } = filters;
    let query = `
      SELECT at.*, dt.name as doc_type_name, dt.category as doc_type_category
      FROM agreement_templates at
      JOIN doc_types dt ON at.doc_type_id = dt.id
      WHERE at.status = 1
    `;
    const params = [];

    if (doc_type_id !== undefined) {
      query += ' AND at.doc_type_id = ?';
      params.push(doc_type_id);
    }

    if (is_current !== undefined) {
      query += ' AND at.is_current = ?';
      params.push(is_current);
    }

    query += ' ORDER BY at.created_at DESC';

    const [rows] = await pool.execute(query, params);
    return rows;
  }

  static async getById(id) {
    const query = `
      SELECT at.*, dt.name as doc_type_name, dt.category as doc_type_category
      FROM agreement_templates at
      JOIN doc_types dt ON at.doc_type_id = dt.id
      WHERE at.id = ? AND at.status = 1
    `;
    const [rows] = await pool.execute(query, [id]);
    return rows[0] || null;
  }

  static async getByDocTypeId(docTypeId, isCurrent = true) {
    const query = `
      SELECT at.*, dt.name as doc_type_name, dt.category as doc_type_category
      FROM agreement_templates at
      JOIN doc_types dt ON at.doc_type_id = dt.id
      WHERE at.doc_type_id = ? AND at.status = 1
    `;
    const params = [docTypeId];

    if (isCurrent) {
      query += ' AND at.is_current = 1';
    }

    query += ' ORDER BY at.created_at DESC LIMIT 1';

    const [rows] = await pool.execute(query, params);
    return rows[0] || null;
  }

  static async create(data) {
    const {
      doc_type_id,
      title,
      content,
      version,
      effective_date,
      created_by,
    } = data;

    // Auto-generate version if not provided
    let finalVersion = version;
    if (!finalVersion) {
      finalVersion = await AgreementTemplate.getNextVersion(doc_type_id);
    }

    // Archive previous versions for this doc_type
    await AgreementTemplate.archivePreviousVersions(doc_type_id);

    const query = `
      INSERT INTO agreement_templates (
        doc_type_id, title, content, version, effective_date,
        is_current, status, created_at, created_by
      ) VALUES (?, ?, ?, ?, ?, 1, 1, ?, ?)
    `;

    const now = getCurrentTimestampString();
    const [result] = await pool.execute(query, [
      doc_type_id,
      title,
      content,
      finalVersion,
      effective_date,
      now,
      created_by,
    ]);

    return result.insertId;
  }

  static async update(id, data) {
    const {
      title,
      content,
      version,
      effective_date,
      is_current,
      updated_by,
    } = data;

    const fields = [];
    const values = [];

    if (title !== undefined) {
      fields.push('title = ?');
      values.push(title);
    }
    if (content !== undefined) {
      fields.push('content = ?');
      values.push(content);
    }
    if (version !== undefined) {
      fields.push('version = ?');
      values.push(version);
    }
    if (effective_date !== undefined) {
      fields.push('effective_date = ?');
      values.push(effective_date);
    }
    if (is_current !== undefined) {
      fields.push('is_current = ?');
      values.push(is_current);
      // If setting as current, archive others
      if (is_current === 1) {
        const template = await AgreementTemplate.getById(id);
        if (template) {
          await AgreementTemplate.archivePreviousVersions(template.doc_type_id, id);
        }
      }
    }

    // Auto-generate version if not provided and content/title is being updated
    if (version === undefined && (content !== undefined || title !== undefined)) {
      const template = await AgreementTemplate.getById(id);
      if (template) {
        const nextVersion = await AgreementTemplate.getNextVersion(template.doc_type_id);
        fields.push('version = ?');
        values.push(nextVersion);
      }
    }

    if (fields.length === 0) return;

    fields.push('updated_at = ?');
    values.push(getCurrentTimestampString());

    if (updated_by !== undefined) {
      fields.push('updated_by = ?');
      values.push(updated_by);
    }

    values.push(id);

    const query = `UPDATE agreement_templates SET ${fields.join(', ')} WHERE id = ?`;
    await pool.execute(query, values);
  }

  static async delete(id) {
    const query = 'UPDATE agreement_templates SET status = 0 WHERE id = ?';
    await pool.execute(query, [id]);
  }

  static async archivePreviousVersions(docTypeId, excludeId = null) {
    let query = 'UPDATE agreement_templates SET is_current = 0 WHERE doc_type_id = ? AND status = 1';
    const params = [docTypeId];

    if (excludeId) {
      query += ' AND id != ?';
      params.push(excludeId);
    }

    await pool.execute(query, params);
  }

  static async getNextVersion(docTypeId) {
    // Get the max version number for this doc_type
    const query = `
      SELECT version
      FROM agreement_templates
      WHERE doc_type_id = ? AND status = 1
      ORDER BY CAST(version AS DECIMAL(10,2)) DESC
      LIMIT 1
    `;
    const [rows] = await pool.execute(query, [docTypeId]);

    if (rows.length === 0) {
      return '1.0'; // First version
    }

    const lastVersion = rows[0].version;
    const versionParts = lastVersion.split('.').map(Number);

    // Increment the minor version (e.g., 1.0 -> 2.0)
    const major = versionParts[0] || 0;
    const minor = versionParts[1] || 0;

    return `${major + 1}.0`;
  }
}

export default AgreementTemplate;
