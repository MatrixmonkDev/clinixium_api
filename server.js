import express from 'express';
import dotenv from 'dotenv';
import cookieParser from 'cookie-parser';
import path from 'path';
import { fileURLToPath } from 'url';
import securityMiddleware from './middleware/securityMiddleware.js';
import rateLimiter from './middleware/rateLimiter.js';
import errorHandler from './middleware/errorHandler.js';
import authRoutes from './services/auth/routes/authRoutes.js';
import physicianRoutes from './services/physicians/routes/physicianRoutes.js';
import physicianAuthRoutes from './services/physicians/routes/physicianAuthRoutes.js';
import adminRoutes from './services/admin/routes/adminRoutes.js';
import adminAuthRoutes from './services/admin/routes/adminAuthRoutes.js';
import adminBlockingRoutes from './services/admin/routes/adminBlockingRoutes.js';
import formRoutes from './services/admin/routes/formRoutes.js';
import roleRoutes from './services/admin/routes/roleRoutes.js';
import moduleRoutes from './services/admin/routes/moduleRoutes.js';
import permissionRoutes from './services/admin/routes/permissionRoutes.js';
import staffRoutes from './services/admin/routes/staffRoutes.js';
import developerRoutes from './services/developer/routes/developerRoutes.js';
import developerAuthRoutes from './services/developer/routes/developerAuthRoutes.js';
import developerFormRoutes from './services/developer/routes/formRoutes.js';
import developerKasmRoutes from './services/developer/routes/kasmRoutes.js';
import validationProjectRoutes from './services/developer/routes/validationProjectRoutes.js';
import developerProjectPhysicianRoutes from './services/developer/routes/projectPhysicianRoutes.js';
import developerWorkspaceAccessLogRoutes from './services/developer/routes/workspaceAccessLogRoutes.js';
import uploadRoutes from './services/shared/routes/uploadRoutes.js';
import optionsRoutes from './services/shared/routes/optionsRoutes.js';
import profileUpdateRoutes from './services/shared/routes/profileUpdateRoutes.js';
import stateRoutes from './services/shared/routes/stateRoutes.js';
import kasmProxyRoutes from './services/shared/routes/kasmProxyRoutes.js';
import webhookRoutes from './services/webhooks/routes/webhookRoutes.js';
import profileApprovalRoutes from './services/admin/routes/profileApprovalRoutes.js';
import adminValidationProjectRoutes from './services/admin/routes/validationProjectRoutes.js';
import kasmHostRoutes from './services/admin/routes/kasmHostRoutes.js';
import projectPhysicianRoutes from './services/admin/routes/projectPhysicianRoutes.js';
import workspaceAccessLogRoutes from './services/admin/routes/workspaceAccessLogRoutes.js';
import adminCaseAssignmentRoutes from './services/admin/routes/adminCaseAssignmentRoutes.js';
import payoutRoutes from './services/shared/routes/payoutRoutes.js';
import { testDbConnection } from './config/database.js';

dotenv.config();
 
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = process.env.PORT || 3000;

// Trust proxy for reverse proxy (fixes IP address and rate limiter issues)
app.set('trust proxy', true);

// Security middleware
securityMiddleware(app);

// Rate limiting (commented out for development - RE-ENABLE IN PRODUCTION!)
// app.use(rateLimiter);

// Webhook routes MUST be mounted BEFORE body parser to get raw request body for signature verification
app.use('/api/webhooks', webhookRoutes);

// Body parser
app.use(express.json({ limit: '10kb', strict: false }));
app.use(express.urlencoded({ extended: true, limit: '10kb' }));
app.use(cookieParser());

// Serve static files from uploads directory
app.use('/uploads', express.static(path.join(__dirname, 'uploads')));

// Routes
app.use('/api/auth', authRoutes);
app.use('/api/physicians/auth', physicianAuthRoutes);
app.use('/api/physicians', physicianRoutes);
app.use('/api/admin/auth', adminAuthRoutes);
app.use('/api/admin', adminRoutes);
app.use('/api/admin', adminBlockingRoutes);
app.use('/api/admin/forms', formRoutes);
app.use('/api/admin/roles', roleRoutes);
app.use('/api/admin/modules', moduleRoutes);
app.use('/api/admin/permissions', permissionRoutes);
app.use('/api/admin/staff', staffRoutes);
app.use('/api/developer/kasm', developerKasmRoutes);
app.use('/api/developer/auth', developerAuthRoutes);
app.use('/api/developer', developerRoutes);
app.use('/api/developer/forms', developerFormRoutes);
app.use('/api/developer', validationProjectRoutes);
app.use('/api/developer', developerProjectPhysicianRoutes);
app.use('/api/developer', developerWorkspaceAccessLogRoutes);
app.use('/api', uploadRoutes);
app.use('/api', optionsRoutes);
app.use('/api', profileUpdateRoutes);
app.use('/api', stateRoutes);
app.use('/api', kasmProxyRoutes);
app.use('/api/admin', profileApprovalRoutes);
app.use('/api/admin', adminValidationProjectRoutes);
app.use('/api/admin', kasmHostRoutes);
app.use('/api/admin', projectPhysicianRoutes);
app.use('/api/admin', workspaceAccessLogRoutes);
app.use('/api/admin', adminCaseAssignmentRoutes);
app.use('/api', payoutRoutes);

// Health check
app.get('/health', (req, res) => {
  res.status(200).json({
    success: true,
    message: 'Server is running',
    timestamp: new Date().toISOString(),
  });
});

// Root route
app.get('/', (req, res) => {
  res.status(200).json({
    success: true,
    message: 'Clinixium API',
    version: '1.0.0',
  });
});

// 404 handler
app.use((req, res) => {
  res.status(404).json({
    success: false,
    message: 'Route not found',
  });
});

// Error handler (must be last)
app.use(errorHandler);

// Start server
app.listen(PORT, async () => {
  console.log(`🚀 Server running on port ${PORT}`);
  console.log(`📝 Environment: ${process.env.NODE_ENV || 'development'}`);
  console.log(`🔒 Security features enabled`);
  console.log(`📊 Health check: http://localhost:${PORT}/health`);
  await testDbConnection();
});

export default app;
