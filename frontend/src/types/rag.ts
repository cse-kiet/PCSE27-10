export const RAG_STRATEGIES = ['BM25', 'VECTOR', 'HYBRID'] as const;
export type RagStrategy = typeof RAG_STRATEGIES[number];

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
  synthesis?: {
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

export interface RagQueryResponse {
  query: string;
  answer: string;
  citations: string[];
  strategy: RagStrategy;
  k: number;
  retrieval: RetrievalResult;
  synthesisLatencyMs: number;
  totalLatencyMs: number;
  jurisdiction: {
    doctorHospitalId: string;
    doctorHospitalName: string;
    authorizedHospitalCount: number;
  };
}

export interface PatientRagStatus {
  patientId: string;
  totalChunks: number;
  authorizedChunks: number;
  lockedChunks: number;
  hospitalBreakdown: Array<{
    hospitalId: string;
    hospitalName: string;
    chunkCount: number;
    isAuthorized: boolean;
  }>;
}
