import redis from '../../../config/redis.js';
import crypto from 'crypto';

class KasmProxyService {
  /**
   * Generate a random token for Kasm workspace access
   * @returns {string} 32-character random token
   */
  static generateToken() {
    return crypto.randomBytes(16).toString('hex');
  }

  /**
   * Generate and store a session token for physician workspace access
   * @param {number} physicianId - Physician ID
   * @param {number} projectId - Project ID
   * @param {string} ip - Physician's IP address
   * @param {string} userAgent - Physician's user agent
   * @param {Date} expiresAt - Token expiry date/time
   * @returns {Promise<{token: string, proxyUrl: string, expiresAt: Date}>}
   */
  static async generateSessionToken(physicianId, projectId, ip, userAgent, expiresAt) {
    const token = this.generateToken();
    const tokenKey = `kasm_token:${token}`;

    const tokenData = {
      physicianId,
      projectId,
      ip,
      userAgent,
      createdAt: new Date().toISOString(),
      expiresAt: expiresAt.toISOString()
    };

    // Calculate TTL in seconds
    const now = new Date();
    const ttlSeconds = Math.floor((expiresAt - now) / 1000);

    // Store in Redis with TTL
    await redis.set(tokenKey, JSON.stringify(tokenData), 'EX', ttlSeconds);

    // Also store physician-to-tokens mapping for revocation
    const physicianTokensKey = `physician_tokens:${physicianId}:${projectId}`;
    await redis.sadd(physicianTokensKey, token);
    await redis.expire(physicianTokensKey, ttlSeconds);

    const proxyUrl = `${process.env.BASE_URL || 'http://localhost:3000'}/api/proxy/kasm?token=${token}`;

    return {
      token,
      proxyUrl,
      expiresAt
    };
  }

  /**
   * Validate a session token
   * @param {string} token - Token to validate
   * @param {string} ip - Request IP address
   * @param {string} userAgent - Request user agent
   * @returns {Promise<{valid: boolean, physicianId: number, projectId: number} | null>}
   */
  static async validateToken(token, ip, userAgent) {
    const tokenKey = `kasm_token:${token}`;
    const tokenData = await redis.get(tokenKey);

    if (!tokenData) {
      return null;
    }

    const parsed = JSON.parse(tokenData);

    // Check IP binding
    if (parsed.ip !== ip) {
      return null;
    }

    // Check user-agent binding
    if (parsed.userAgent !== userAgent) {
      return null;
    }

    // Check if expired
    if (new Date() > new Date(parsed.expiresAt)) {
      await redis.del(tokenKey);
      return null;
    }

    return {
      valid: true,
      physicianId: parsed.physicianId,
      projectId: parsed.projectId
    };
  }

  /**
   * Revoke all tokens for a physician for a specific project
   * @param {number} physicianId - Physician ID
   * @param {number} projectId - Project ID
   * @returns {Promise<number>} Number of tokens revoked
   */
  static async revokePhysicianTokens(physicianId, projectId) {
    const physicianTokensKey = `physician_tokens:${physicianId}:${projectId}`;
    const tokens = await redis.smembers(physicianTokensKey);

    if (tokens.length === 0) {
      return 0;
    }

    // Delete all tokens
    const pipeline = redis.pipeline();
    for (const token of tokens) {
      pipeline.del(`kasm_token:${token}`);
    }
    pipeline.del(physicianTokensKey);
    await pipeline.exec();

    return tokens.length;
  }

  /**
   * Delete a specific token
   * @param {string} token - Token to delete
   * @returns {Promise<boolean>} True if deleted
   */
  static async deleteToken(token) {
    const tokenKey = `kasm_token:${token}`;
    const result = await redis.del(tokenKey);
    return result > 0;
  }
}

export default KasmProxyService;
