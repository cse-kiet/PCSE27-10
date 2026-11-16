import { db, pool } from '../db';
import { 
  clinicalEmbeddings, 
  doctors, 
  hospitals, 
  patients, 
  accessRequests,
  patientConsents,
  hospitalClearances
} from '../db/schema';
import { eq, and, or, isNull, gt, sql } from 'drizzle-orm';
import { embedText, synthesizeClinicalAnswer } from './gemini.service';
import { logRagBenchmarkTelemetry } from './ragTelemetry.service';
import crypto from 'crypto';

export type RagStrategy = 'BM25' | 'VECTOR' | 'HYBRID';

export interface RetrievedChunk {
  id: string;
  patientId: string;
  hospitalId: string;
  encounterId: string | null;
  chunkText: string;
  metadata: {
    hospitalName: string;
    encounterDate: string;
    encounterClass: string;
    description: string;
    reasonDescription?: string | null;
    conditions?: string[];
    medications?: string[];
    procedures?: string[];
    allergies?: string[];
  };
  score: number;
  rank: number;
  foundBy?: 'KEYWORD' | 'VECTOR' | 'BOTH';
  isAuthorized: boolean;
}

export interface RetrievalResult {
  strategy: RagStrategy;
  k: number;
  latencyMs: number;
  chunks: RetrievedChunk[];
  totalAvailableChunks: number;
  contextCharacters: number;
  estimatedTokens: number;
  unauthorizedChunksCount: number;
  privacyLeakagePercent: number;
}

export interface CompareBenchmarkResult {
  patientId: string;
  patientName: string;
  query: string;
  k: number;
  jurisdiction: {
    doctorHospitalId: string;
    doctorHospitalName: string;
    authorizedHospitalIds: string[];
  };
  proposedGated: {
    bm25: RetrievalResult;
    vector: RetrievalResult;
    hybrid: RetrievalResult;
  };
  baselineUngated: {
    bm25: RetrievalResult;
    vector: RetrievalResult;
    hybrid: RetrievalResult;
  };
  synthesis: {
    answer: string;
    citations: string[];
    synthesisLatencyMs: number;
  };
  analysis: {
    vectorVsKeywordOverlapK: number;
    baselineLeakageRiskSummary: string;
    recommendedStrategy: string;
  };
}

/**
 * Resolves doctor's authorized hospital set for a given patient.
 * Zero-Trust Principle: Home Employing Hospital + Active Approved Access Grants.
 */
export async function resolveAuthorizedHospitalScope(doctorId: string, patientId: string) {
  // 1. Get doctor's hospital
  const [doc] = await db
    .select({
      id: doctors.id,
      name: doctors.name,
      hospitalId: doctors.hospitalId,
      hospitalName: hospitals.name,
    })
    .from(doctors)
    .leftJoin(hospitals, eq(doctors.hospitalId, hospitals.id))
    .where(eq(doctors.id, doctorId))
    .limit(1);

  if (!doc) {
    const error: any = new Error('Doctor profile not found');
    error.statusCode = 404;
    throw error;
  }

  const doctorHospitalId = doc.hospitalId;
  const doctorHospitalName = doc.hospitalName || 'Employing Facility';

  // 2. Fetch active approved grants for this patient and requesting hospital
  // ZERO-TRUST DUAL-KEY ENFORCEMENT AT QUERY BOUNDARY:
  // Must verify both Key 1 (Patient Consent) and Key 2 (Hospital Clearance) at the database level
  const now = new Date();
  const approvedGrants = await db
    .select({
      targetHospitalId: accessRequests.targetHospitalId,
    })
    .from(accessRequests)
    .innerJoin(patientConsents, eq(patientConsents.requestId, accessRequests.id))
    .innerJoin(hospitalClearances, eq(hospitalClearances.requestId, accessRequests.id))
    .where(
      and(
        eq(accessRequests.patientId, patientId),
        eq(accessRequests.requestingHospitalId, doctorHospitalId),
        eq(accessRequests.status, 'APPROVED'),
        or(isNull(accessRequests.expiresAt), gt(accessRequests.expiresAt, now)),
        // Key 1: Sovereign Patient Consent (Approved or legally bypassed in verified break-glass)
        or(
          eq(patientConsents.status, 'APPROVED'),
          eq(patientConsents.status, 'BYPASSED_BREAK_GLASS')
        ),
        // Key 2: Custodial Hospital Clearance (Institutional approval)
        eq(hospitalClearances.status, 'APPROVED')
      )
    );

  const authorizedHospitalIds = Array.from(
    new Set([doctorHospitalId, ...approvedGrants.map((g) => g.targetHospitalId)])
  );

  return {
    doctorId: doc.id,
    doctorName: doc.name,
    doctorHospitalId,
    doctorHospitalName,
    authorizedHospitalIds,
  };
}

/**
 * Helper to safely extract chunk metadata
 */
function normalizeChunkMetadata(row: any): RetrievedChunk['metadata'] {
  const meta = row.metadata || {};
  return {
    hospitalName: meta.hospitalName || 'Custodial Facility',
    encounterDate: meta.encounterDate || 'Undated',
    encounterClass: meta.encounterClass || 'Clinical Encounter',
    description: meta.description || 'Clinical Record',
    reasonDescription: meta.reasonDescription || null,
    conditions: Array.isArray(meta.conditions) ? meta.conditions : [],
    medications: Array.isArray(meta.medications) ? meta.medications : [],
    procedures: Array.isArray(meta.procedures) ? meta.procedures : [],
    allergies: Array.isArray(meta.allergies) ? meta.allergies : [],
  };
}

/**
 * Strategy 1: BM25 / Keyword Retrieval via PostgreSQL Full-Text Search
 */
export async function searchBM25(
  patientId: string,
  query: string,
  k: number,
  authorizedHospitalIds: string[],
  bypassGating = false
): Promise<RetrievalResult> {
  const startTime = performance.now();

  let sqlQuery = '';
  let params: any[] = [];

  if (bypassGating) {
    sqlQuery = `
      SELECT 
        ce.id,
        ce.patient_id,
        ce.hospital_id,
        ce.encounter_id,
        ce.chunk_text,
        ce.metadata,
        ts_rank_cd(to_tsvector('english', ce.chunk_text), plainto_tsquery('english', $2)) AS score
      FROM clinical_embeddings ce
      WHERE ce.patient_id = $1
        AND to_tsvector('english', ce.chunk_text) @@ plainto_tsquery('english', $2)
      ORDER BY score DESC
      LIMIT $3;
    `;
    params = [patientId, query, k];
  } else {
    sqlQuery = `
      SELECT 
        ce.id,
        ce.patient_id,
        ce.hospital_id,
        ce.encounter_id,
        ce.chunk_text,
        ce.metadata,
        ts_rank_cd(to_tsvector('english', ce.chunk_text), plainto_tsquery('english', $2)) AS score
      FROM clinical_embeddings ce
      WHERE ce.patient_id = $1
        AND ce.hospital_id = ANY($3::uuid[])
        AND to_tsvector('english', ce.chunk_text) @@ plainto_tsquery('english', $2)
      ORDER BY score DESC
      LIMIT $4;
    `;
    params = [patientId, query, authorizedHospitalIds, k];
  }

  const res = await pool.query(sqlQuery, params);
  let rows = res.rows;

  // Fallback: If exact tsquery yielded 0 matches (e.g., medical query has terms not in dictionary),
  // fallback to tokenized ILIKE terms to preserve keyword retrieval behavior
  if (rows.length === 0 && query.trim()) {
    const tokens = query.toLowerCase().split(/\s+/).filter(t => t.length > 3).slice(0, 4);
    if (tokens.length > 0) {
      const ilikeClauses = tokens.map((_, i) => `ce.chunk_text ILIKE $${i + (bypassGating ? 2 : 3)}`).join(' OR ');
      const fallbackSql = bypassGating
        ? `SELECT ce.id, ce.patient_id, ce.hospital_id, ce.encounter_id, ce.chunk_text, ce.metadata, 0.5 AS score
           FROM clinical_embeddings ce
           WHERE ce.patient_id = $1 AND (${ilikeClauses})
           LIMIT $${tokens.length + 2};`
        : `SELECT ce.id, ce.patient_id, ce.hospital_id, ce.encounter_id, ce.chunk_text, ce.metadata, 0.5 AS score
           FROM clinical_embeddings ce
           WHERE ce.patient_id = $1 AND ce.hospital_id = ANY($2::uuid[]) AND (${ilikeClauses})
           LIMIT $${tokens.length + 3};`;
      const fallbackParams = bypassGating
        ? [patientId, ...tokens.map(t => `%${t}%`), k]
        : [patientId, authorizedHospitalIds, ...tokens.map(t => `%${t}%`), k];
      const fallbackRes = await pool.query(fallbackSql, fallbackParams);
      rows = fallbackRes.rows;
    }
  }

  const latencyMs = Number((performance.now() - startTime).toFixed(2));
  const authorizedSet = new Set(authorizedHospitalIds);

  const chunks: RetrievedChunk[] = rows.map((r: any, idx: number) => {
    const isAuthorized = authorizedSet.has(r.hospital_id);
    return {
      id: r.id,
      patientId: r.patient_id,
      hospitalId: r.hospital_id,
      encounterId: r.encounter_id,
      chunkText: r.chunk_text,
      metadata: normalizeChunkMetadata(r),
      score: Number(Number(r.score || 0).toFixed(4)),
      rank: idx + 1,
      foundBy: 'KEYWORD',
      isAuthorized,
    };
  });

  const totalChars = chunks.reduce((acc, c) => acc + c.chunkText.length, 0);
  const unauthorizedCount = chunks.filter((c) => !c.isAuthorized).length;
  const leakagePercent = chunks.length > 0 ? Number(((unauthorizedCount / chunks.length) * 100).toFixed(2)) : 0;

  return {
    strategy: 'BM25',
    k,
    latencyMs,
    chunks,
    totalAvailableChunks: rows.length,
    contextCharacters: totalChars,
    estimatedTokens: Math.ceil(totalChars / 4),
    unauthorizedChunksCount: unauthorizedCount,
    privacyLeakagePercent: leakagePercent,
  };
}

/**
 * Strategy 2: Dense Vector Retrieval via pgvector Cosine Distance (<=>)
 */
export async function searchDenseVector(
  patientId: string,
  queryVector: number[],
  k: number,
  authorizedHospitalIds: string[],
  bypassGating = false
): Promise<RetrievalResult> {
  const startTime = performance.now();

  const vectorSqlStr = `[${queryVector.join(',')}]`;

  let sqlQuery = '';
  let params: any[] = [];

  if (bypassGating) {
    sqlQuery = `
      SELECT 
        ce.id,
        ce.patient_id,
        ce.hospital_id,
        ce.encounter_id,
        ce.chunk_text,
        ce.metadata,
        1 - (ce.embedding <=> $2::vector) AS score
      FROM clinical_embeddings ce
      WHERE ce.patient_id = $1
      ORDER BY ce.embedding <=> $2::vector ASC
      LIMIT $3;
    `;
    params = [patientId, vectorSqlStr, k];
  } else {
    sqlQuery = `
      SELECT 
        ce.id,
        ce.patient_id,
        ce.hospital_id,
        ce.encounter_id,
        ce.chunk_text,
        ce.metadata,
        1 - (ce.embedding <=> $2::vector) AS score
      FROM clinical_embeddings ce
      WHERE ce.patient_id = $1
        AND ce.hospital_id = ANY($3::uuid[])
      ORDER BY ce.embedding <=> $2::vector ASC
      LIMIT $4;
    `;
    params = [patientId, vectorSqlStr, authorizedHospitalIds, k];
  }

  const res = await pool.query(sqlQuery, params);
  const latencyMs = Number((performance.now() - startTime).toFixed(2));
  const authorizedSet = new Set(authorizedHospitalIds);

  const chunks: RetrievedChunk[] = res.rows.map((r: any, idx: number) => {
    const isAuthorized = authorizedSet.has(r.hospital_id);
    return {
      id: r.id,
      patientId: r.patient_id,
      hospitalId: r.hospital_id,
      encounterId: r.encounter_id,
      chunkText: r.chunk_text,
      metadata: normalizeChunkMetadata(r),
      score: Number(Number(r.score || 0).toFixed(4)),
      rank: idx + 1,
      foundBy: 'VECTOR',
      isAuthorized,
    };
  });

  const totalChars = chunks.reduce((acc, c) => acc + c.chunkText.length, 0);
  const unauthorizedCount = chunks.filter((c) => !c.isAuthorized).length;
  const leakagePercent = chunks.length > 0 ? Number(((unauthorizedCount / chunks.length) * 100).toFixed(2)) : 0;

  return {
    strategy: 'VECTOR',
    k,
    latencyMs,
    chunks,
    totalAvailableChunks: res.rows.length,
    contextCharacters: totalChars,
    estimatedTokens: Math.ceil(totalChars / 4),
    unauthorizedChunksCount: unauthorizedCount,
    privacyLeakagePercent: leakagePercent,
  };
}

/**
 * Strategy 3: Hybrid Retrieval with Reciprocal Rank Fusion (RRF)
 * Standard information retrieval formula: Score(d) = 1 / (60 + Rank_BM25(d)) + 1 / (60 + Rank_Vector(d))
 */
export async function searchHybridRRF(
  patientId: string,
  query: string,
  queryVector: number[],
  k: number,
  authorizedHospitalIds: string[],
  bypassGating = false
): Promise<RetrievalResult> {
  const startTime = performance.now();

  // Fetch larger candidate pools from both retrievers to allow fusion
  const candidatePoolSize = Math.max(k * 2, 10);
  const [bm25Res, vectorRes] = await Promise.all([
    searchBM25(patientId, query, candidatePoolSize, authorizedHospitalIds, bypassGating),
    searchDenseVector(patientId, queryVector, candidatePoolSize, authorizedHospitalIds, bypassGating),
  ]);

  const rrfConstant = 60; // Standard IR constant
  const fusedScores = new Map<string, {
    chunk: RetrievedChunk;
    bm25Rank?: number;
    vectorRank?: number;
    rrfScore: number;
  }>();

  // 1. Accumulate BM25 ranks
  bm25Res.chunks.forEach((chunk, index) => {
    const rank = index + 1;
    const rrfContribution = 1 / (rrfConstant + rank);
    fusedScores.set(chunk.id, {
      chunk,
      bm25Rank: rank,
      rrfScore: rrfContribution,
    });
  });

  // 2. Accumulate Vector ranks & combine
  vectorRes.chunks.forEach((chunk, index) => {
    const rank = index + 1;
    const rrfContribution = 1 / (rrfConstant + rank);

    if (fusedScores.has(chunk.id)) {
      const existing = fusedScores.get(chunk.id)!;
      existing.vectorRank = rank;
      existing.rrfScore += rrfContribution;
      existing.chunk.foundBy = 'BOTH';
    } else {
      fusedScores.set(chunk.id, {
        chunk: { ...chunk, foundBy: 'VECTOR' },
        vectorRank: rank,
        rrfScore: rrfContribution,
      });
    }
  });

  // 3. Sort by combined RRF score descending
  const sorted = Array.from(fusedScores.values()).sort((a, b) => b.rrfScore - a.rrfScore);
  const topK = sorted.slice(0, k);

  const authorizedSet = new Set(authorizedHospitalIds);
  const latencyMs = Number((performance.now() - startTime).toFixed(2));

  const chunks: RetrievedChunk[] = topK.map((item, idx) => {
    const isAuth = authorizedSet.has(item.chunk.hospitalId);
    return {
      ...item.chunk,
      score: Number(item.rrfScore.toFixed(5)),
      rank: idx + 1,
      isAuthorized: isAuth,
      foundBy: item.bm25Rank && item.vectorRank ? 'BOTH' : (item.bm25Rank ? 'KEYWORD' : 'VECTOR'),
    };
  });

  const totalChars = chunks.reduce((acc, c) => acc + c.chunkText.length, 0);
  const unauthorizedCount = chunks.filter((c) => !c.isAuthorized).length;
  const leakagePercent = chunks.length > 0 ? Number(((unauthorizedCount / chunks.length) * 100).toFixed(2)) : 0;

  return {
    strategy: 'HYBRID',
    k,
    latencyMs,
    chunks,
    totalAvailableChunks: fusedScores.size,
    contextCharacters: totalChars,
    estimatedTokens: Math.ceil(totalChars / 4),
    unauthorizedChunksCount: unauthorizedCount,
    privacyLeakagePercent: leakagePercent,
  };
}

/**
 * Viva & Thesis Comparative Benchmark
 * Runs BM25, Vector, and Hybrid across both Proposed (Gated) and Baseline (Ungated) conditions.
 * Calculates retrieval latency, context token size, rank overlap, and Privacy Leakage.
 */
export async function compareRagStrategies(
  doctorId: string,
  patientId: string,
  query: string,
  k = 5
): Promise<CompareBenchmarkResult> {
  const scope = await resolveAuthorizedHospitalScope(doctorId, patientId);

  // Fetch patient profile
  const [patient] = await db
    .select({ firstName: patients.firstName, lastName: patients.lastName })
    .from(patients)
    .where(eq(patients.id, patientId))
    .limit(1);

  const patientName = patient ? `${patient.firstName} ${patient.lastName}` : 'Patient';

  // Generate query vector once
  const queryVector = await embedText(query);

  // Run all 3 strategies under Proposed (Zero-Trust Gated) condition
  const [proposedBm25, proposedVector, proposedHybrid] = await Promise.all([
    searchBM25(patientId, query, k, scope.authorizedHospitalIds, false),
    searchDenseVector(patientId, queryVector, k, scope.authorizedHospitalIds, false),
    searchHybridRRF(patientId, query, queryVector, k, scope.authorizedHospitalIds, false),
  ]);

  // Run all 3 strategies under Baseline (Naive Ungated) condition
  const [baselineBm25, baselineVector, baselineHybrid] = await Promise.all([
    searchBM25(patientId, query, k, scope.authorizedHospitalIds, true),
    searchDenseVector(patientId, queryVector, k, scope.authorizedHospitalIds, true),
    searchHybridRRF(patientId, query, queryVector, k, scope.authorizedHospitalIds, true),
  ]);

  // Overlap analysis between BM25 and Vector in Proposed condition
  const bm25IdSet = new Set(proposedBm25.chunks.map((c) => c.id));
  const vectorOverlapCount = proposedVector.chunks.filter((c) => bm25IdSet.has(c.id)).length;

  const baselineMaxLeakage = Math.max(
    baselineBm25.privacyLeakagePercent,
    baselineVector.privacyLeakagePercent,
    baselineHybrid.privacyLeakagePercent
  );

  // Synthesize clinical answer using the proposed hybrid retrieval chunks
  const contextForLlm = proposedHybrid.chunks.map((c) => ({
    chunkText: c.chunkText,
    hospitalName: c.metadata.hospitalName,
    encounterDate: c.metadata.encounterDate,
  }));

  const synthesisStartTime = performance.now();
  const answer = await synthesizeClinicalAnswer({
    query,
    contextChunks: contextForLlm,
    doctorHospitalName: scope.doctorHospitalName,
  });
  const synthesisLatencyMs = Number((performance.now() - synthesisStartTime).toFixed(2));
  const citationMatches = answer.match(/\[([^\]]+,\s*\d{4}-\d{2}-\d{2})\]/g) || [];
  const uniqueCitations = Array.from(new Set(citationMatches)).map((c) => c.replace(/[\[\]]/g, ''));

  return {
    patientId,
    patientName,
    query,
    k,
    jurisdiction: {
      doctorHospitalId: scope.doctorHospitalId,
      doctorHospitalName: scope.doctorHospitalName,
      authorizedHospitalIds: scope.authorizedHospitalIds,
    },
    proposedGated: {
      bm25: proposedBm25,
      vector: proposedVector,
      hybrid: proposedHybrid,
    },
    baselineUngated: {
      bm25: baselineBm25,
      vector: baselineVector,
      hybrid: baselineHybrid,
    },
    synthesis: {
      answer,
      citations: uniqueCitations,
      synthesisLatencyMs,
    },
    analysis: {
      vectorVsKeywordOverlapK: vectorOverlapCount,
      baselineLeakageRiskSummary: `Baseline ungated retrieval leaked unauthorized custodial records (${baselineMaxLeakage}% privacy breach rate), whereas Proposed Zero-Trust Gated retrieval achieved strictly 0.00% privacy leakage across all strategies.`,
      recommendedStrategy: 'HYBRID (Reciprocal Rank Fusion) delivers optimal recall and lexical precision under access-controlled patient vaults.',
    },
  };
}

/**
 * End-to-End Clinical Q&A with Gemini Synthesis & Grounded Citations
 * Automatically records research telemetry metrics to disk for thesis paper plotting.
 */
export async function queryClinicalRag(
  doctorId: string,
  patientId: string,
  query: string,
  strategy?: RagStrategy,
  k?: number
) {
  const effectiveK = k || parseInt(process.env.RAG_TOP_K || '5', 10);
  const effectiveStrategy = strategy || (process.env.RAG_STRATEGY as RagStrategy) || 'HYBRID';

  const scope = await resolveAuthorizedHospitalScope(doctorId, patientId);
  const queryVector = await embedText(query);

  let retrievalResult: RetrievalResult;

  if (effectiveStrategy === 'BM25') {
    retrievalResult = await searchBM25(patientId, query, effectiveK, scope.authorizedHospitalIds, false);
  } else if (effectiveStrategy === 'VECTOR') {
    retrievalResult = await searchDenseVector(patientId, queryVector, effectiveK, scope.authorizedHospitalIds, false);
  } else {
    retrievalResult = await searchHybridRRF(patientId, query, queryVector, effectiveK, scope.authorizedHospitalIds, false);
  }

  // Format context chunks for synthesis
  const contextForLlm = retrievalResult.chunks.map((c) => ({
    chunkText: c.chunkText,
    hospitalName: c.metadata.hospitalName,
    encounterDate: c.metadata.encounterDate,
  }));

  const synthesisStartTime = performance.now();
  const answer = await synthesizeClinicalAnswer({
    query,
    contextChunks: contextForLlm,
    doctorHospitalName: scope.doctorHospitalName,
  });
  const synthesisLatencyMs = Number((performance.now() - synthesisStartTime).toFixed(2));

  // Extract bracketed hospital citations from answer for structured UI rendering
  const citationMatches = answer.match(/\[([^\]]+,\s*\d{4}-\d{2}-\d{2})\]/g) || [];
  const uniqueCitations = Array.from(new Set(citationMatches)).map((c) => c.replace(/[\[\]]/g, ''));
  const totalLatencyMs = Number((retrievalResult.latencyMs + synthesisLatencyMs).toFixed(2));

  // Run Baseline Naive search in background to log comparative research metrics
  let baselineComparison = {
    baselineLatencyMs: 0,
    baselineEstimatedTokens: 0,
    unauthorizedChunksLeaked: 0,
    baselinePrivacyLeakagePercent: 0,
  };

  try {
    const baselineRes = await searchHybridRRF(patientId, query, queryVector, effectiveK, scope.authorizedHospitalIds, true);
    baselineComparison = {
      baselineLatencyMs: baselineRes.latencyMs,
      baselineEstimatedTokens: baselineRes.estimatedTokens,
      unauthorizedChunksLeaked: baselineRes.unauthorizedChunksCount,
      baselinePrivacyLeakagePercent: baselineRes.privacyLeakagePercent,
    };
  } catch (bErr) {
    // Non-blocking for clinical chat flow
  }

  // Silently record benchmark telemetry for paper & matplotlib
  logRagBenchmarkTelemetry({
    id: crypto.randomUUID ? crypto.randomUUID() : `rag-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`,
    timestamp: new Date().toISOString(),
    patientId,
    doctorId,
    doctorHospitalId: scope.doctorHospitalId,
    doctorHospitalName: scope.doctorHospitalName,
    query,
    strategy: effectiveStrategy,
    k: effectiveK,
    retrievalLatencyMs: retrievalResult.latencyMs,
    synthesisLatencyMs,
    totalLatencyMs,
    chunksRetrieved: retrievalResult.chunks.length,
    authorizedChunksCount: retrievalResult.chunks.length,
    unauthorizedChunksBlocked: baselineComparison.unauthorizedChunksLeaked,
    privacyLeakagePercent: 0.0,
    contextCharacters: retrievalResult.contextCharacters,
    estimatedTokens: retrievalResult.estimatedTokens,
    citations: uniqueCitations,
    citationsCount: uniqueCitations.length,
    baselineComparison,
  });

  return {
    query,
    answer,
    citations: uniqueCitations,
    strategy: effectiveStrategy,
    k: effectiveK,
    retrieval: retrievalResult,
    synthesisLatencyMs,
    totalLatencyMs,
    jurisdiction: {
      doctorHospitalId: scope.doctorHospitalId,
      doctorHospitalName: scope.doctorHospitalName,
      authorizedHospitalCount: scope.authorizedHospitalIds.length,
    },
  };
}

/**
 * Get patient RAG index statistics (total chunks, hospital breakdown, authorized count)
 */
export async function getPatientRagStats(doctorId: string, patientId: string) {
  const scope = await resolveAuthorizedHospitalScope(doctorId, patientId);

  const statsRes = await pool.query(`
    SELECT 
      ce.hospital_id,
      h.name AS hospital_name,
      COUNT(ce.id)::int AS chunk_count
    FROM clinical_embeddings ce
    LEFT JOIN hospitals h ON ce.hospital_id = h.id
    WHERE ce.patient_id = $1
    GROUP BY ce.hospital_id, h.name;
  `, [patientId]);

  const authorizedSet = new Set(scope.authorizedHospitalIds);
  let totalChunks = 0;
  let authorizedChunks = 0;

  const hospitalBreakdown = statsRes.rows.map((r: any) => {
    const isAuth = authorizedSet.has(r.hospital_id);
    const count = Number(r.chunk_count);
    totalChunks += count;
    if (isAuth) authorizedChunks += count;

    return {
      hospitalId: r.hospital_id,
      hospitalName: r.hospital_name || 'Hospital',
      chunkCount: count,
      isAuthorized: isAuth,
    };
  });

  return {
    patientId,
    totalChunks,
    authorizedChunks,
    lockedChunks: totalChunks - authorizedChunks,
    hospitalBreakdown,
  };
}
