import pool from '../../../config/database.js';
import { getCurrentTimestampString } from '../../../utils/timestamp.js';

class DocType {
  static async list(filters = {}) {
    const { who_used, category, is_active } = filters;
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
    return rows;
  }

  static async getById(id) {
    const query = 'SELECT * FROM doc_types WHERE id = ? AND status = 1';
    const [rows] = await pool.execute(query, [id]);
    return rows[0] || null;
  }

  static async getByIdWithAllTemplates(id) {
    const query = `
      SELECT dt.*, 
        JSON_ARRAYAGG(
          JSON_OBJECT(
            'id', at.id,
            'title', at.title,
            'content', at.content,
            'version', at.version,
            'effective_date', at.effective_date,
            'is_current', at.is_current,
            'status', at.status,
            'created_at', at.created_at,
            'created_by', at.created_by,
            'updated_at', at.updated_at,
            'updated_by', at.updated_by
          )
        ) as templates
      FROM doc_types dt
      LEFT JOIN agreement_templates at ON dt.id = at.doc_type_id AND at.status = 1
      WHERE dt.id = ? AND dt.status = 1
      GROUP BY dt.id
    `;
    const [rows] = await pool.execute(query, [id]);
    return rows[0] || null;
  }

  static async create(data) {
    const {
      name,
      description,
      category,
      who_used = 3,
      is_active = 1,
    } = data;

    const query = `
      INSERT INTO doc_types (name, description, category, who_used, is_active, status, created_at)
      VALUES (?, ?, ?, ?, ?, 1, ?)
    `;

    const now = getCurrentTimestampString();
    const [result] = await pool.execute(query, [
      name,
      description ?? null,
      category,
      who_used,
      is_active,
      now,
    ]);

    return result.insertId;
  }

  static async update(id, data) {
    const {
      name,
      description,
      category,
      who_used,
      is_active,
    } = data;

    const fields = [];
    const values = [];

    if (name !== undefined) {
      fields.push('name = ?');
      values.push(name);
    }
    if (description !== undefined) {
      fields.push('description = ?');
      values.push(description);
    }
    if (category !== undefined) {
      fields.push('category = ?');
      values.push(category);
    }
    if (who_used !== undefined) {
      fields.push('who_used = ?');
      values.push(who_used);
    }
    if (is_active !== undefined) {
      fields.push('is_active = ?');
      values.push(is_active);
    }

    if (fields.length === 0) return;

    fields.push('created_at = ?');
    values.push(getCurrentTimestampString());
    values.push(id);

    const query = `UPDATE doc_types SET ${fields.join(', ')} WHERE id = ?`;
    await pool.execute(query, values);
  }

  static async delete(id) {
    const query = 'UPDATE doc_types SET status = 0 WHERE id = ?';
    await pool.execute(query, [id]);
  }
}

export default DocType;
