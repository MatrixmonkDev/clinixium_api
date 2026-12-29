import express from 'express';
import AdminCaseAssignmentController from '../controllers/AdminCaseAssignmentController.js';
import authMiddleware from '../../../middleware/authMiddleware.js';

const router = express.Router();

// Review physician submission (Admin/Developer only)
router.put('/case-assignments/:id/review', authMiddleware(['admin', 'developer']), AdminCaseAssignmentController.reviewSubmission);

// Request clarification (Admin/Developer only)
router.put('/case-assignments/:id/request-clarification', authMiddleware(['admin', 'developer']), AdminCaseAssignmentController.requestClarification);

// Get physician assignment with submitted data (Admin/Developer only)
router.get('/case-assignments/:id/data', authMiddleware(['admin', 'developer']), AdminCaseAssignmentController.getAssignmentData);

// Get all assignments for a project (Admin/Developer only)
router.get('/validation-projects/:project_id/assignments', authMiddleware(['admin', 'developer']), AdminCaseAssignmentController.getProjectAssignments);

// Get all physicians' submissions for a specific case (Admin/Developer only)
router.get('/cases/:case_id/submissions', authMiddleware(['admin', 'developer']), AdminCaseAssignmentController.getCaseSubmissions);

// Get comprehensive project data with cases, assignments, and form submissions (Admin/Developer only)
router.get('/validation-projects/:project_id/comprehensive-data', authMiddleware(['admin', 'developer']), AdminCaseAssignmentController.getProjectComprehensiveData);

// Get physician completion status for a project (Admin/Developer only)
router.get('/validation-projects/:project_id/physicians/:physicianId/completion-status', authMiddleware(['admin', 'developer']), AdminCaseAssignmentController.getPhysicianCompletionStatus);

// Generate PDF report for physician project (Admin/Developer only)
router.get('/validation-projects/:project_id/physicians/:physicianId/report/pdf', authMiddleware(['admin', 'developer']), AdminCaseAssignmentController.generatePhysicianReport);

export default router;
