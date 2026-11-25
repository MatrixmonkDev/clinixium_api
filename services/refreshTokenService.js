import pool from '../config/database.js';
import { randomBytes } from 'crypto';
import { v4 as uuidv4 } from 'uuid';
import { getCurrentTimestampString } from '../utils/timestamp.js';

class RefreshTokenService {
  static async generateRefreshToken(userId, userType, options = {}) {
    const token = randomBytes(64).toString('hex');
    const expiresAt = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000); // 30 days
    const now = getCurrentTimestampString();
    const sessionId = options.sessionId || uuidv4();

    const query = `
      INSERT INTO refresh_tokens 
      (user_id, user_type, session_id, token, expires_at, created_at, device_name, device_type, ip_address, user_agent, location, last_active_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `;

    await pool.execute(query, [
      userId,
      userType,
      sessionId,
      token,
      expiresAt,
      now,
      options.deviceName || null,
      options.deviceType || null,
      options.ipAddress || null,
      options.userAgent || null,
      options.location || null,
      now
    ]);

    return token;
  }

  static async verifyRefreshToken(token) {
    const query = `
      SELECT * FROM refresh_tokens
      WHERE token = ? AND revoked = 0 AND expires_at > NOW()
    `;

    const [rows] = await pool.execute(query, [token]);
    return rows[0];
  }

  static async revokeRefreshToken(token) {
    const now = getCurrentTimestampString();
    const query = `
      UPDATE refresh_tokens
      SET revoked = 1, revoked_at = ?
      WHERE token = ?
    `;

    await pool.execute(query, [now, token]);
  }

  static async revokeAllUserTokens(userId, userType) {
    const now = getCurrentTimestampString();
    const query = `
      UPDATE refresh_tokens
      SET revoked = 1, revoked_at = ?
      WHERE user_id = ? AND user_type = ? AND revoked = 0
    `;

    await pool.execute(query, [now, userId, userType]);
  }

  static async cleanupExpiredTokens() {
    const query = `
      DELETE FROM refresh_tokens
      WHERE expires_at < NOW() OR (revoked = 1 AND revoked_at < DATE_SUB(NOW(), INTERVAL 7 DAY))
    `;

    await pool.execute(query);
  }

  static async getActiveSessions(userId, userType) {
    const query = `
      SELECT id, session_id, device_name, device_type, ip_address, location, 
             created_at, last_active_at, expires_at
      FROM refresh_tokens
      WHERE user_id = ? AND user_type = ? AND revoked = 0 AND expires_at > NOW()
      ORDER BY last_active_at DESC
    `;
    const [rows] = await pool.execute(query, [userId, userType]);
    return rows;
  }

  static async revokeSessionById(sessionId) {
    const now = getCurrentTimestampString();
    const query = `
      UPDATE refresh_tokens
      SET revoked = 1, revoked_at = ?
      WHERE id = ?
    `;
    await pool.execute(query, [now, sessionId]);
  }

  static async revokeSessionBySessionId(sessionId, userId, userType) {
    const now = getCurrentTimestampString();
    const query = `
      UPDATE refresh_tokens
      SET revoked = 1, revoked_at = ?
      WHERE session_id = ? AND user_id = ? AND user_type = ?
    `;
    await pool.execute(query, [now, sessionId, userId, userType]);
  }

  static async revokeAllSessionsExceptCurrent(userId, userType, currentSessionId) {
    const now = getCurrentTimestampString();
    const query = `
      UPDATE refresh_tokens
      SET revoked = 1, revoked_at = ?
      WHERE user_id = ? AND user_type = ? AND revoked = 0 AND session_id != ?
    `;
    await pool.execute(query, [now, userId, userType, currentSessionId]);
  }

  static async updateLastActive(token) {
    const now = getCurrentTimestampString();
    const query = `
      UPDATE refresh_tokens
      SET last_active_at = ?
      WHERE token = ? AND revoked = 0
    `;
    await pool.execute(query, [now, token]);
  }

  static async getSessionByToken(token) {
    const query = `
      SELECT session_id FROM refresh_tokens
      WHERE token = ? AND revoked = 0 AND expires_at > NOW()
    `;
    const [rows] = await pool.execute(query, [token]);
    return rows[0];
  }
}

export default RefreshTokenService;
