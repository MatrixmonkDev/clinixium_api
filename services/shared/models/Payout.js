import pool from '../../../config/database.js';
import { v4 as uuidv4 } from 'uuid';

class Payout {
  static async create(data) {
    const {
      assignment_id,
      physician_id,
      project_id,
      physician_hourly_rate,
      developer_hourly_rate,
      physician_amount,
      developer_amount,
      hours_worked,
      payout_method = 'internal_wallet',
      transaction_description = 'Physician Payout',
    } = data;

    const payout_uuid = uuidv4();
    const transaction_id = uuidv4();

    const query = `
      INSERT INTO payouts (
        payout_uuid, transaction_id, transaction_type, transaction_description,
        assignment_id, physician_id, project_id,
        physician_hourly_rate, developer_hourly_rate, physician_amount, developer_amount, hours_worked,
        payout_status, payout_method, created_at, updated_at, is_active
      ) VALUES (?, ?, 'credit', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending', ?, NOW(), NOW(), 1)
    `;

    const [result] = await pool.execute(query, [
      payout_uuid,
      transaction_id,
      transaction_description,
      assignment_id || null,
      physician_id,
      project_id,
      physician_hourly_rate,
      developer_hourly_rate,
      physician_amount,
      developer_amount,
      hours_worked,
      payout_method,
    ]);

    return result.insertId;
  }

  static async findById(id) {
    const query = `
      SELECT
        p.*,
        ph.first_name,
        ph.last_name,
        ph.email as physician_email,
        ph.anonymous_name,
        vp.project_title,
        vp.project_code,
        dm.user_name as developer_name
      FROM payouts p
      JOIN physicians ph ON p.physician_id = ph.id
      JOIN validation_projects vp ON p.project_id = vp.id
      JOIN developer_mst dm ON vp.developer_id = dm.id
      WHERE p.id = ? AND p.is_active = 1
    `;
    const [rows] = await pool.execute(query, [id]);
    return rows[0];
  }

  static async findByUuid(uuid) {
    const query = 'SELECT * FROM payouts WHERE payout_uuid = ? AND is_active = 1';
    const [rows] = await pool.execute(query, [uuid]);
    return rows[0];
  }

  static async findByPhysicianId(physicianId, filters = {}) {
    let query = `
      SELECT 
        p.*,
        vp.project_title,
        vp.project_code
      FROM payouts p
      JOIN validation_projects vp ON p.project_id = vp.id
      WHERE p.physician_id = ? 
        AND p.is_active = 1
    `;
    const params = [physicianId];

    if (filters.payout_status) {
      query += ' AND p.payout_status = ?';
      params.push(filters.payout_status);
    }

    query += ' ORDER BY p.created_at DESC';

    const [rows] = await pool.execute(query, params);
    return rows;
  }

  static async findByProjectId(projectId, filters = {}) {
    let query = `
      SELECT
        p.*,
        ph.first_name,
        ph.last_name,
        ph.email as physician_email,
        ph.anonymous_name
      FROM payouts p
      JOIN physicians ph ON p.physician_id = ph.id
      WHERE p.project_id = ?
        AND p.is_active = 1
    `;
    const params = [projectId];

    if (filters.payout_status) {
      query += ' AND p.payout_status = ?';
      params.push(filters.payout_status);
    }

    query += ' ORDER BY p.created_at DESC';

    const [rows] = await pool.execute(query, params);
    return rows;
  }

  static async findAll(filters = {}) {
    let query = `
      SELECT
        p.*,
        ph.first_name,
        ph.last_name,
        ph.email as physician_email,
        ph.anonymous_name,
        vp.project_title,
        vp.project_code,
        dm.user_name as developer_name
      FROM payouts p
      JOIN physicians ph ON p.physician_id = ph.id
      JOIN validation_projects vp ON p.project_id = vp.id
      JOIN developer_mst dm ON vp.developer_id = dm.id
      WHERE p.is_active = 1
    `;
    const params = [];

    if (filters.payout_status) {
      query += ' AND p.payout_status = ?';
      params.push(filters.payout_status);
    }

    if (filters.physician_id) {
      query += ' AND p.physician_id = ?';
      params.push(filters.physician_id);
    }

    if (filters.project_id) {
      query += ' AND p.project_id = ?';
      params.push(filters.project_id);
    }

    if (filters.project_ids && Array.isArray(filters.project_ids)) {
      const placeholders = filters.project_ids.map(() => '?').join(',');
      query += ` AND p.project_id IN (${placeholders})`;
      params.push(...filters.project_ids);
    }

    if (filters.payout_method) {
      query += ' AND p.payout_method = ?';
      params.push(filters.payout_method);
    }

    query += ' ORDER BY p.created_at DESC';

    const [rows] = await pool.execute(query, params);
    return rows;
  }

  static async updateStatus(id, status, additionalData = {}) {
    const fields = ['payout_status = ?', 'updated_at = NOW()'];
    const values = [status];

    // Add timestamp based on status
    if (status === 'approved') {
      fields.push('approved_at = NOW()');
    } else if (status === 'processing') {
      fields.push('processed_at = NOW()');
    } else if (status === 'completed') {
      fields.push('completed_at = NOW()');
    }

    // Add additional data if provided
    for (const [key, value] of Object.entries(additionalData)) {
      if (value !== undefined) {
        fields.push(`${key} = ?`);
        values.push(value);
      }
    }

    values.push(id);

    const query = `UPDATE payouts SET ${fields.join(', ')} WHERE id = ?`;
    await pool.execute(query, values);
  }

  static async approve(id, approvedBy, adminNotes = null, amount = null) {
    const connection = await pool.getConnection();
    await connection.beginTransaction();

    try {
      const payout = await this.findById(id);
      if (!payout) {
        throw new Error('Payout not found');
      }

      // Use provided amount or fallback to physician_amount
      const creditAmount = amount || payout.physician_amount;

      // Update payout status to approved
      await this.updateStatus(id, 'approved', {
        approved_by: approvedBy,
        admin_notes: adminNotes,
      });

      // Update payout to completed
      await this.updateStatus(id, 'completed');

      await connection.commit();
      connection.release();
      return true;
    } catch (error) {
      await connection.rollback();
      connection.release();
      throw error;
    }
  }

  static async createAndApprove(data, approvedBy) {
    const connection = await pool.getConnection();
    await connection.beginTransaction();

    try {
      const {
        assignment_id,
        physician_id,
        project_id,
        physician_hourly_rate,
        developer_hourly_rate,
        physician_amount,
        developer_amount,
        hours_worked,
        payout_method = 'internal_wallet',
        transaction_description = 'Physician Payout',
      } = data;

      const payout_uuid = uuidv4();
      const transaction_id = uuidv4();

      const insertQuery = `
        INSERT INTO payouts (
          payout_uuid, transaction_id, transaction_type, transaction_description,
          assignment_id, physician_id, project_id,
          physician_hourly_rate, developer_hourly_rate, physician_amount, developer_amount, hours_worked,
          payout_status, payout_method, approved_by, approved_at, completed_at,
          created_at, updated_at, is_active
        ) VALUES (?, ?, 'credit', ?, ?, ?, ?, ?, ?, ?, ?, ?, 'completed', ?, ?, NOW(), NOW(), NOW(), NOW(), 1)
      `;

      const [result] = await connection.execute(insertQuery, [
        payout_uuid,
        transaction_id,
        transaction_description,
        assignment_id || null,
        physician_id,
        project_id,
        physician_hourly_rate,
        developer_hourly_rate,
        physician_amount,
        developer_amount,
        hours_worked,
        payout_method,
        approvedBy,
      ]);

      const payoutId = result.insertId;

      await connection.commit();
      connection.release();
      return payoutId;
    } catch (error) {
      await connection.rollback();
      connection.release();
      throw error;
    }
  }

  static async delete(id) {
    const query = 'UPDATE payouts SET is_active = 0 WHERE id = ?';
    await pool.execute(query, [id]);
  }

  static async getStats(filters = {}) {
    let query = `
      SELECT
        COUNT(*) as total_payouts,
        SUM(CASE WHEN payout_status = 'pending' THEN 1 ELSE 0 END) as pending_payouts,
        SUM(CASE WHEN payout_status = 'approved' THEN 1 ELSE 0 END) as approved_payouts,
        SUM(CASE WHEN payout_status = 'completed' THEN 1 ELSE 0 END) as completed_payouts,
        SUM(CASE WHEN payout_status = 'failed' THEN 1 ELSE 0 END) as failed_payouts,
        SUM(CASE WHEN payout_status = 'completed' THEN physician_amount ELSE 0 END) as total_paid
      FROM payouts
      WHERE is_active = 1
    `;
    const params = [];

    if (filters.physician_id) {
      query += ' AND physician_id = ?';
      params.push(filters.physician_id);
    }

    if (filters.project_id) {
      query += ' AND project_id = ?';
      params.push(filters.project_id);
    }

    if (filters.project_ids && Array.isArray(filters.project_ids)) {
      const placeholders = filters.project_ids.map(() => '?').join(',');
      query += ` AND project_id IN (${placeholders})`;
      params.push(...filters.project_ids);
    }

    const [rows] = await pool.execute(query, params);
    return rows[0];
  }

  static async getPhysicianBalance(physicianId) {
    const query = `
      SELECT
        COALESCE(SUM(CASE WHEN transaction_type = 'credit' AND payout_status = 'completed' THEN physician_amount ELSE 0 END), 0) as total_earned,
        COALESCE(SUM(CASE WHEN transaction_type = 'debit' AND payout_status = 'completed' THEN physician_amount ELSE 0 END), 0) as total_withdrawn,
        COALESCE(SUM(CASE WHEN transaction_type = 'credit' AND payout_status = 'completed' THEN physician_amount ELSE 0 END), 0) -
        COALESCE(SUM(CASE WHEN transaction_type = 'debit' AND payout_status = 'completed' THEN physician_amount ELSE 0 END), 0) as current_balance
      FROM payouts
      WHERE physician_id = ? AND is_active = 1
    `;
    const [rows] = await pool.execute(query, [physicianId]);
    return {
      current_balance: parseFloat(rows[0].current_balance),
      total_earned: parseFloat(rows[0].total_earned),
      total_withdrawn: parseFloat(rows[0].total_withdrawn),
    };
  }

  static async getTransactionHistory(physicianId, filters = {}) {
    let query = `
      SELECT
        p.*,
        vp.project_title,
        vp.project_code
      FROM payouts p
      LEFT JOIN validation_projects vp ON p.project_id = vp.id
      WHERE p.physician_id = ?
        AND p.is_active = 1
    `;
    const params = [physicianId];

    if (filters.transaction_type) {
      query += ' AND p.transaction_type = ?';
      params.push(filters.transaction_type);
    }

    if (filters.from_date) {
      query += ' AND p.created_at >= ?';
      params.push(filters.from_date);
    }

    if (filters.to_date) {
      query += ' AND p.created_at <= ?';
      params.push(filters.to_date);
    }

    query += ' ORDER BY p.created_at DESC';

    if (filters.limit) {
      query += ' LIMIT ?';
      params.push(filters.limit);
    }

    if (filters.offset) {
      query += ' OFFSET ?';
      params.push(filters.offset);
    }

    const [rows] = await pool.execute(query, params);
    return rows;
  }

  static async createManualTransaction(data) {
    const {
      physician_id,
      amount,
      transaction_type,
      description,
      reference_id = null,
    } = data;

    const payout_uuid = uuidv4();
    const transaction_id = uuidv4();

    const query = `
      INSERT INTO payouts (
        payout_uuid, transaction_id, transaction_type, transaction_description,
        physician_id, physician_amount,
        payout_status, payout_method,
        admin_notes, is_active, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, 'completed', 'internal_wallet', ?, 1, NOW(), NOW())
    `;

    const [result] = await pool.execute(query, [
      payout_uuid,
      transaction_id,
      transaction_type,
      description,
      physician_id,
      amount,
      reference_id ? `Reference: ${reference_id}` : null,
    ]);

    return result.insertId;
  }
}

export default Payout;
