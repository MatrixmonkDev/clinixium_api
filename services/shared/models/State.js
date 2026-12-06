import pool from '../../../config/database.js';

class State {
  static async findAll() {
    const query = `
      SELECT id, name, short_name
      FROM states
      WHERE is_active = 1
      ORDER BY name ASC
    `;
    const [rows] = await pool.execute(query);
    return rows;
  }

  static async findById(id) {
    const query = `
      SELECT id, name, short_name
      FROM states
      WHERE id = ? AND is_active = 1
    `;
    const [rows] = await pool.execute(query, [id]);
    return rows[0] || null;
  }

  static async findByShortName(shortName) {
    const query = `
      SELECT id, name, short_name
      FROM states
      WHERE short_name = ? AND is_active = 1
    `;
    const [rows] = await pool.execute(query, [shortName]);
    return rows[0] || null;
  }
}

export default State;
