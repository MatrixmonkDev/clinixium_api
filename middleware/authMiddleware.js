import jwt from 'jsonwebtoken';
import { tokenBlacklist } from '../utils/tokenBlacklist.js';

const authMiddleware = (allowedUserTypes = null) => {
  return (req, res, next) => {
    try {
      const authHeader = req.headers.authorization;

      if (!authHeader || !authHeader.startsWith('Bearer ')) {
        return res.status(401).json({
          success: false,
          message: 'No token provided',
        });
      }

      const token = authHeader.substring(7);
      
      // Check if token is blacklisted
      if (tokenBlacklist.isBlacklisted(token)) {
        return res.status(401).json({
          success: false,
          message: 'Session has been revoked. Please login again.',
        });
      }
      
      const decoded = jwt.verify(token, process.env.JWT_SECRET);

      // Debug log
      // console.log('Auth middleware check:', {
      //   allowedUserTypes,
      //   decodedUserType: decoded.userType,
      //   includes: allowedUserTypes ? allowedUserTypes.includes(decoded.userType) : 'N/A',
      //   url: req.url
      // });

      // Check user type if specified
      if (allowedUserTypes && !allowedUserTypes.includes(decoded.userType)) {
        return res.status(403).json({
          success: false,
          message: 'Access denied. Insufficient permissions.',
        });
      }

      req.user = decoded;
      next();
    } catch (error) {
      return res.status(401).json({
        success: false,
        message: 'Invalid or expired token',
      });
    }
  };
};

export const checkPermission = (module, permission) => {
  return async (req, res, next) => {
    try {
      // Import Admin only when needed to avoid circular dependency
      const Admin = (await import('../services/admin/models/Admin.js')).default;
      const adminId = req.user.id;
      const hasPermission = await Admin.hasPermission(adminId, module, permission);

      if (!hasPermission) {
        return res.status(403).json({
          success: false,
          message: 'Access denied. Insufficient permissions.',
        });
      }

      next();
    } catch (error) {
      return res.status(500).json({
        success: false,
        message: 'Error checking permissions',
      });
    }
  };
};

export default authMiddleware;
