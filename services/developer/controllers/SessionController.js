import RefreshTokenService from '../../../services/refreshTokenService.js';
import { getRefreshTokenFromCookie } from '../../../utils/refreshCookie.js';

class SessionController {
  static async getActiveSessions(req, res, next) {
    try {
      const userId = req.user.id;
      const userType = 'developer';
      const currentRefreshToken = getRefreshTokenFromCookie(req);

      const sessions = await RefreshTokenService.getActiveSessions(userId, userType);

      let currentSessionId = null;
      if (currentRefreshToken) {
        const currentSessionData = await RefreshTokenService.getSessionByToken(currentRefreshToken);
        if (currentSessionData) {
          currentSessionId = currentSessionData.session_id;
        }
      }

      res.status(200).json({
        success: true,
        data: sessions.map(s => ({
          id: s.id,
          sessionId: s.session_id,
          device: s.device_name || 'Unknown Device',
          deviceType: s.device_type || 'desktop',
          location: s.location || 'Unknown',
          ipAddress: s.ip_address,
          lastActive: s.last_active_at,
          createdAt: s.created_at,
          isCurrent: currentSessionId === s.session_id
        }))
      });
    } catch (error) {
      next(error);
    }
  }

  static async revokeSession(req, res, next) {
    try {
      const { sessionId } = req.params;
      const userId = req.user.id;
      const userType = 'developer';

      // Verify the session belongs to this user
      const session = await RefreshTokenService.getActiveSessions(userId, userType);
      const sessionExists = session.find(s => s.session_id === sessionId);

      if (!sessionExists) {
        return res.status(404).json({
          success: false,
          message: 'Session not found'
        });
      }

      await RefreshTokenService.revokeSessionBySessionId(sessionId, userId, userType);

      res.status(200).json({
        success: true,
        message: 'Session revoked successfully'
      });
    } catch (error) {
      next(error);
    }
  }

  static async revokeOtherSessions(req, res, next) {
    try {
      const userId = req.user.id;
      const userType = 'developer';
      const currentRefreshToken = getRefreshTokenFromCookie(req);

      if (!currentRefreshToken) {
        return res.status(400).json({
          success: false,
          message: 'No current session found'
        });
      }

      const currentSessionData = await RefreshTokenService.getSessionByToken(currentRefreshToken);

      if (!currentSessionData) {
        return res.status(400).json({
          success: false,
          message: 'Invalid current session'
        });
      }

      await RefreshTokenService.revokeAllSessionsExceptCurrent(
        userId,
        userType,
        currentSessionData.session_id
      );

      res.status(200).json({
        success: true,
        message: 'All other sessions revoked successfully'
      });
    } catch (error) {
      next(error);
    }
  }
}

export default SessionController;
