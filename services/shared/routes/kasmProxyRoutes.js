import express from 'express';
import KasmProxyController from '../controllers/KasmProxyController.js';

const router = express.Router();

// Public proxy endpoint (no auth - token provides authentication)
router.get('/proxy/kasm', KasmProxyController.getKasmProxy);

export default router;
