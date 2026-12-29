import express from 'express';
import PhysicianCaseAssignmentController from '../controllers/PhysicianCaseAssignmentController.js';
import authMiddleware from '../../../middleware/authMiddleware.js';

const router = express.Router();

// Submit form for a case (Physician only) - Auto-submits case when all forms are complete
router.post('/case-assignments/:id/submit-form', authMiddleware(['physician']), PhysicianCaseAssignmentController.submitForm);

// Get submitted form data for an assignment (Physician only)
router.get('/case-assignments/:id/form-data', authMiddleware(['physician']), PhysicianCaseAssignmentController.getAssignmentFormData);

// Respond to clarification (Physician only)
router.put('/case-assignments/:id/respond-clarification', authMiddleware(['physician']), PhysicianCaseAssignmentController.respondClarification);

// Get physician's case assignments for a project (Physician only)
router.get('/projects/:project_id/case-assignments', authMiddleware(['physician']), PhysicianCaseAssignmentController.getPhysicianCases);

// Get completion status for a project (Physician only)
router.get('/projects/:project_id/completion-status', authMiddleware(['physician']), PhysicianCaseAssignmentController.getCompletionStatus);

export default router;
