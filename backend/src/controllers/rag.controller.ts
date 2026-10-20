import { Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import { 
  queryClinicalRag, 
  compareRagStrategies, 
  getPatientRagStats, 
  RagStrategy 
} from '../services/rag.service';
import { getRagTelemetryRecords } from '../services/ragTelemetry.service';

const ragQuerySchema = z.object({
  patientId: z.string().uuid('Invalid patient ID format'),
  query: z.string().min(2, 'Query must be at least 2 characters').max(1000),
  strategy: z.enum(['BM25', 'VECTOR', 'HYBRID']).optional(),
  k: z.coerce.number().int().min(1).max(20).optional(),
});

const ragCompareSchema = z.object({
  patientId: z.string().uuid('Invalid patient ID format'),
  query: z.string().min(2, 'Query must be at least 2 characters').max(1000),
  k: z.coerce.number().int().min(1).max(20).default(5),
});

/**
 * POST /api/rag/query
 * Executes doctor clinical query with selected retrieval strategy and grounded synthesis.
 */
export async function queryRagHandler(req: Request, res: Response, next: NextFunction) {
  try {
    const doctorId = (req as any).user?.doctorId || (req as any).user?.id;
    if (!doctorId) {
      const error: any = new Error('Doctor authentication context required');
      error.statusCode = 403;
      throw error;
    }

    const { patientId, query, strategy, k } = ragQuerySchema.parse(req.body);
    const result = await queryClinicalRag(doctorId, patientId, query, strategy as RagStrategy | undefined, k);

    res.json({
      status: 'success',
      data: result,
    });
  } catch (error) {
    next(error);
  }
}

/**
 * GET /api/rag/telemetry
 * Returns logged research benchmark telemetry records.
 */
export async function getRagTelemetryHandler(req: Request, res: Response, next: NextFunction) {
  try {
    const records = getRagTelemetryRecords();
    res.json({
      status: 'success',
      count: records.length,
      data: records,
    });
  } catch (error) {
    next(error);
  }
}

/**
 * POST /api/rag/compare
 * Viva & Thesis comparative evaluation benchmark (BM25 vs Dense Vector vs Hybrid RRF under Gated vs Baseline).
 */
export async function compareRagHandler(req: Request, res: Response, next: NextFunction) {
  try {
    const doctorId = (req as any).user?.doctorId || (req as any).user?.id;
    if (!doctorId) {
      const error: any = new Error('Doctor authentication context required');
      error.statusCode = 403;
      throw error;
    }

    const { patientId, query, k } = ragCompareSchema.parse(req.body);
    const result = await compareRagStrategies(doctorId, patientId, query, k);

    res.json({
      status: 'success',
      data: result,
    });
  } catch (error) {
    next(error);
  }
}

/**
 * GET /api/rag/status/:patientId
 * Returns indexing and authorized vault breakdown for a given patient.
 */
export async function getPatientRagStatusHandler(req: Request, res: Response, next: NextFunction) {
  try {
    const doctorId = (req as any).user?.doctorId || (req as any).user?.id;
    if (!doctorId) {
      const error: any = new Error('Doctor authentication context required');
      error.statusCode = 403;
      throw error;
    }

    const patientId = req.params.patientId as string;
    const stats = await getPatientRagStats(doctorId, patientId);

    res.json({
      status: 'success',
      data: stats,
    });
  } catch (error) {
    next(error);
  }
}
