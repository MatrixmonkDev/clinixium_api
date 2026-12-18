import express from 'express';
import AdminController from '../controllers/adminController.js';
import SessionController from '../controllers/SessionController.js';
import DocTypeController from '../controllers/DocTypeController.js';
import AgreementTemplateController from '../controllers/AgreementTemplateController.js';
import Admin from '../models/Admin.js';
import { validate, simpleChangePasswordSchema, staffUpdateProfileSchema, docTypeCreateSchema, docTypeUpdateSchema, agreementTemplateCreateSchema, agreementTemplateUpdateSchema } from '../../../utils/validators.js';
import authMiddleware from '../../../middleware/authMiddleware.js';
import medicalDepartmentRoutes from './medicalDepartmentRoutes.js';
import medicalCategoryRoutes from './medicalCategoryRoutes.js';
import practiceSettingRoutes from './practiceSettingRoutes.js';
import imagingModalityRoutes from './imagingModalityRoutes.js';
import aiAnnotationExperienceRoutes from './aiAnnotationExperienceRoutes.js';

const router = express.Router();

router.get('/me', authMiddleware(['admin']), async (req, res, next) => {
  try {
    const adminId = req.user.id;
    const admin = await Admin.getPublicProfile(adminId);
    const roles = await Admin.getRoles(adminId);
    const permissions = await Admin.getAllPermissions(adminId);

    res.status(200).json({
      success: true,
      data: {
        ...admin,
        roles,
        permissions
      }
    });
  } catch (error) {
    next(error);
  }
});

router.get('/profile', authMiddleware(['admin']), AdminController.getProfile);
router.put('/profile', authMiddleware(['admin']), validate(staffUpdateProfileSchema), AdminController.updateProfile);
router.post('/change-password', authMiddleware(['admin']), validate(simpleChangePasswordSchema), AdminController.changePassword);
router.get('/login-history', authMiddleware(['admin']), AdminController.getLoginHistory);
router.get('/physicians', authMiddleware(['admin']), AdminController.getPhysiciansList);
router.get('/physicians/:physicianId', authMiddleware(['admin']), AdminController.getPhysicianDetails);
router.put('/physicians/:physicianId/approve', authMiddleware(['admin']), AdminController.approvePhysician);
router.get('/developers', authMiddleware(['admin']), AdminController.getDevelopersList);
router.get('/developers/pending', authMiddleware(['admin']), AdminController.getPendingDevelopers);
router.get('/developers/:developerId', authMiddleware(['admin']), AdminController.getDeveloperDetails);
router.put('/developers/:developerId/approve', authMiddleware(['admin']), AdminController.approveDeveloper);
router.get('/users/:userType/:userId/login-history', authMiddleware(['admin']), AdminController.getUserLoginHistory);
router.get('/credential-expiry', authMiddleware(['admin']), AdminController.getCredentialExpiryDashboard);

// Session management routes
router.get('/sessions', authMiddleware(['admin']), SessionController.getActiveSessions);
router.delete('/sessions/:sessionId', authMiddleware(['admin']), SessionController.revokeSession);
router.post('/sessions/revoke-others', authMiddleware(['admin']), SessionController.revokeOtherSessions);

// Onboarding-related routes
router.use(medicalDepartmentRoutes);
router.use(medicalCategoryRoutes);
router.use(practiceSettingRoutes);
router.use(imagingModalityRoutes);
router.use(aiAnnotationExperienceRoutes);

// Doc Type management routes (admin only)
router.get('/doc-types', authMiddleware(['admin']), DocTypeController.list);
router.get('/doc-types/:id', authMiddleware(['admin']), DocTypeController.getById);
router.post('/doc-types', authMiddleware(['admin']), validate(docTypeCreateSchema), DocTypeController.create);
router.put('/doc-types/:id', authMiddleware(['admin']), validate(docTypeUpdateSchema), DocTypeController.update);
router.delete('/doc-types/:id', authMiddleware(['admin']), DocTypeController.delete);

// Agreement Template management routes (admin only)
router.get('/agreement-templates', authMiddleware(['admin']), AgreementTemplateController.list);
router.get('/agreement-templates/:id', authMiddleware(['admin']), AgreementTemplateController.getById);
router.post('/agreement-templates', authMiddleware(['admin']), validate(agreementTemplateCreateSchema), AgreementTemplateController.create);
router.put('/agreement-templates/:id', authMiddleware(['admin']), validate(agreementTemplateUpdateSchema), AgreementTemplateController.update);
router.delete('/agreement-templates/:id', authMiddleware(['admin']), AgreementTemplateController.delete);

export default router;
