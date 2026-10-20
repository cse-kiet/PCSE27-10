import { Router } from 'express';
import { authenticate, requireRole } from '../middlewares/auth.middleware';
import * as ragController from '../controllers/rag.controller';

export const ragRouter = Router();

// All RAG endpoints require Doctor authentication context
ragRouter.use(authenticate);
ragRouter.use(requireRole('DOCTOR'));

/**
 * POST /api/rag/query
 * Production Clinical Copilot query with selected retrieval strategy (BM25, VECTOR, HYBRID)
 */
ragRouter.post('/query', ragController.queryRagHandler);

/**
 * POST /api/rag/compare
 * Viva & Thesis comparative evaluation benchmark (BM25 vs VECTOR vs HYBRID under Gated vs Baseline)
 */
ragRouter.post('/compare', ragController.compareRagHandler);

/**
 * GET /api/rag/status/:patientId
 * Retrieval index statistics & authorized hospital breakdown
 */
ragRouter.get('/status/:patientId', ragController.getPatientRagStatusHandler);

/**
 * GET /api/rag/telemetry
 * Logged RAG benchmark telemetry records for paper analytics
 */
ragRouter.get('/telemetry', ragController.getRagTelemetryHandler);
