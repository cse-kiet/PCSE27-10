import fs from 'fs';
import path from 'path';

export interface RagTelemetryRecord {
  id: string;
  timestamp: string;
  patientId: string;
  doctorId: string;
  doctorHospitalId: string;
  doctorHospitalName: string;
  query: string;
  strategy: 'BM25' | 'VECTOR' | 'HYBRID';
  k: number;
  retrievalLatencyMs: number;
  synthesisLatencyMs: number;
  totalLatencyMs: number;
  chunksRetrieved: number;
  authorizedChunksCount: number;
  unauthorizedChunksBlocked: number;
  privacyLeakagePercent: number; // 0.00% for Proposed Zero-Trust
  contextCharacters: number;
  estimatedTokens: number;
  citations: string[];
  citationsCount: number;
  baselineComparison: {
    baselineLatencyMs: number;
    baselineEstimatedTokens: number;
    unauthorizedChunksLeaked: number;
    baselinePrivacyLeakagePercent: number;
  };
}

const DATA_DIR = path.resolve(__dirname, '../../data');
const JSONL_FILE = path.join(DATA_DIR, 'rag_benchmark_telemetry.jsonl');
const CSV_FILE = path.join(DATA_DIR, 'rag_benchmark_telemetry.csv');

function ensureDataDir() {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
}

const CSV_HEADER = [
  'id',
  'timestamp',
  'patient_id',
  'doctor_id',
  'doctor_hospital',
  'query',
  'strategy',
  'k',
  'retrieval_latency_ms',
  'synthesis_latency_ms',
  'total_latency_ms',
  'chunks_retrieved',
  'authorized_chunks_count',
  'unauthorized_chunks_blocked',
  'privacy_leakage_percent',
  'context_chars',
  'estimated_tokens',
  'citations_count',
  'baseline_latency_ms',
  'baseline_tokens',
  'baseline_unauthorized_leaked',
  'baseline_leakage_percent',
].join(',') + '\n';

/**
 * Automatically logs a benchmark telemetry record for research analysis & Matplotlib visualization.
 */
export function logRagBenchmarkTelemetry(record: RagTelemetryRecord): void {
  try {
    ensureDataDir();

    // 1. Append to JSON Lines file (.jsonl)
    const jsonLine = JSON.stringify(record) + '\n';
    fs.appendFileSync(JSONL_FILE, jsonLine, 'utf-8');

    // 2. Append to CSV file (.csv) for rapid pandas/excel loading
    const csvExists = fs.existsSync(CSV_FILE);
    if (!csvExists) {
      fs.writeFileSync(CSV_FILE, CSV_HEADER, 'utf-8');
    }

    const escapeCsv = (str: string) => `"${str.replace(/"/g, '""')}"`;
    const csvRow = [
      record.id,
      record.timestamp,
      record.patientId,
      record.doctorId,
      escapeCsv(record.doctorHospitalName),
      escapeCsv(record.query),
      record.strategy,
      record.k,
      record.retrievalLatencyMs,
      record.synthesisLatencyMs,
      record.totalLatencyMs,
      record.chunksRetrieved,
      record.authorizedChunksCount,
      record.unauthorizedChunksBlocked,
      record.privacyLeakagePercent,
      record.contextCharacters,
      record.estimatedTokens,
      record.citationsCount,
      record.baselineComparison.baselineLatencyMs,
      record.baselineComparison.baselineEstimatedTokens,
      record.baselineComparison.unauthorizedChunksLeaked,
      record.baselineComparison.baselinePrivacyLeakagePercent,
    ].join(',') + '\n';

    fs.appendFileSync(CSV_FILE, csvRow, 'utf-8');
  } catch (err) {
    console.error('⚠️ Failed to write RAG benchmark telemetry log:', err);
  }
}

/**
 * Read all telemetry records from log file.
 */
export function getRagTelemetryRecords(): RagTelemetryRecord[] {
  try {
    if (!fs.existsSync(JSONL_FILE)) {
      return [];
    }
    const content = fs.readFileSync(JSONL_FILE, 'utf-8');
    return content
      .split('\n')
      .filter((line) => line.trim().length > 0)
      .map((line) => JSON.parse(line));
  } catch (err) {
    console.error('⚠️ Failed to read telemetry logs:', err);
    return [];
  }
}

/**
 * Clear telemetry logs (for starting a clean evaluation run).
 */
export function clearRagTelemetryRecords(): void {
  try {
    if (fs.existsSync(JSONL_FILE)) fs.unlinkSync(JSONL_FILE);
    if (fs.existsSync(CSV_FILE)) fs.unlinkSync(CSV_FILE);
  } catch (err) {
    console.error('⚠️ Failed to clear telemetry logs:', err);
  }
}
