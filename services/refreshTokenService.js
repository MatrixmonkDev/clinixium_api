import pool from '../config/database.js';
import { randomBytes } from 'crypto';
import { v4 as uuidv4 } from 'uuid';
import { getCurrentTimestampString } from '../utils/timestamp.js';
import { tokenBlacklist } from '../utils/tokenBlacklist.js';

class RefreshTokenService {
  static async generateRefreshToken(userId, userType, options = {}) {
    const token = randomBytes(64).toString('hex');
    const expiresAt = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000); // 30 days
    const now = getCurrentTimestampString();
    const sessionId = options.sessionId || uuidv4();

    // Use INSERT ... ON DUPLICATE KEY UPDATE to handle race conditions
    // If session_id already exists, update the token instead of failing
    const query = `
      INSERT INTO refresh_tokens
      (user_id, user_type, session_id, token, expires_at, created_at, device_name, device_type, ip_address, user_agent, location, last_active_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON DUPLICATE KEY UPDATE
        token = VALUES(token),
        expires_at = VALUES(expires_at),
        last_active_at = VALUES(last_active_at),
        device_name = VALUES(device_name),
        device_type = VALUES(device_type),
        ip_address = VALUES(ip_address),
        user_agent = VALUES(user_agent),
        location = VALUES(location)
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

    return { token, sessionId };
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
    // Cleanup expired refresh tokens
    const refreshQuery = `
      DELETE FROM refresh_tokens
      WHERE expires_at < NOW() OR (revoked = 1 AND revoked_at < DATE_SUB(NOW(), INTERVAL 7 DAY))
    `;
    await pool.execute(refreshQuery);
    
    // Cleanup expired access tokens
    const accessQuery = `
      DELETE FROM access_tokens
      WHERE expires_at < NOW()
    `;
    await pool.execute(accessQuery);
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
    
    // Get all REFRESH tokens for this session
    const refreshTokensQuery = `
      SELECT token FROM refresh_tokens
      WHERE session_id = ? AND user_id = ? AND user_type = ? AND revoked = 0
    `;
    const [refreshTokens] = await pool.execute(refreshTokensQuery, [sessionId, userId, userType]);
    
    // Blacklist all refresh tokens
    refreshTokens.forEach(t => {
      tokenBlacklist.addToken(t.token);
    });
    
    // Get all ACCESS tokens for this session
    const accessTokensQuery = `
      SELECT token FROM access_tokens
      WHERE session_id = ? AND user_id = ? AND user_type = ? AND expires_at > NOW()
    `;
    const [accessTokens] = await pool.execute(accessTokensQuery, [sessionId, userId, userType]);
    
    // Blacklist all access tokens
    accessTokens.forEach(t => {
      tokenBlacklist.addToken(t.token);
    });
    
    // Revoke refresh tokens in database
    const query = `
      UPDATE refresh_tokens
      SET revoked = 1, revoked_at = ?
      WHERE session_id = ? AND user_id = ? AND user_type = ?
    `;
    await pool.execute(query, [now, sessionId, userId, userType]);
  }

  static async revokeAllSessionsExceptCurrent(userId, userType, currentSessionId) {
    const now = getCurrentTimestampString();
    
    // Get all REFRESH tokens for sessions to be revoked
    const refreshTokensQuery = `
      SELECT token FROM refresh_tokens
      WHERE user_id = ? AND user_type = ? AND revoked = 0 AND session_id != ?
    `;
    const [refreshTokens] = await pool.execute(refreshTokensQuery, [userId, userType, currentSessionId]);
    
    // Blacklist all refresh tokens
    refreshTokens.forEach(t => {
      tokenBlacklist.addToken(t.token);
    });
    
    // Get all ACCESS tokens for sessions to be revoked
    const accessTokensQuery = `
      SELECT token FROM access_tokens
      WHERE user_id = ? AND user_type = ? AND session_id != ? AND expires_at > NOW()
    `;
    const [accessTokens] = await pool.execute(accessTokensQuery, [userId, userType, currentSessionId]);
    
    // Blacklist all access tokens
    accessTokens.forEach(t => {
      tokenBlacklist.addToken(t.token);
    });
    
    // Revoke in database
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

  static async rotateRefreshToken(oldToken, newToken, newExpiresAt) {
    const now = getCurrentTimestampString();
    
    // Blacklist old refresh token
    tokenBlacklist.addToken(oldToken);
    
    const query = `
      UPDATE refresh_tokens
      SET token = ?, expires_at = ?, last_active_at = ?
      WHERE token = ? AND revoked = 0
    `;
    await pool.execute(query, [newToken, newExpiresAt, now, oldToken]);
    return newToken;
  }
}

export default RefreshTokenService;
