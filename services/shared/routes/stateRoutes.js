import express from 'express';
import StateController from '../controllers/StateController.js';

const router = express.Router();

// List all states (public endpoint)
router.get('/states', StateController.listStates);

// Get state by ID (public endpoint)
router.get('/states/:id', StateController.getStateById);

export default router;
