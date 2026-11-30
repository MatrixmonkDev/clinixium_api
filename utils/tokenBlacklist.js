/**
 * Token blacklist for immediate session revocation
 * In production, use Redis instead of in-memory Set
 */

class TokenBlacklist {
  constructor() {
    this.blacklistedTokens = new Set();
  }

  /**
   * Add a token to blacklist
   */
  addToken(token) {
    this.blacklistedTokens.add(token);
  }

  /**
   * Check if a token is blacklisted
   */
  isBlacklisted(token) {
    return this.blacklistedTokens.has(token);
  }

  /**
   * Clean up expired tokens (call periodically)
   */
  cleanup() {
    // In production with Redis, this would use TTL
    // For in-memory, we can just clear periodically
    // This is a no-op for the simple implementation
  }
}

// Export singleton instance
export const tokenBlacklist = new TokenBlacklist();
