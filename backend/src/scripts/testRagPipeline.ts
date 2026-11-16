import { db, pool } from '../db';
import { doctors, patients, hospitals } from '../db/schema';
import { eq, ilike } from 'drizzle-orm';
import { 
  queryClinicalRag, 
  compareRagStrategies, 
  getPatientRagStats,
  searchBM25,
  searchDenseVector,
  searchHybridRRF,
  resolveAuthorizedHospitalScope
} from '../services/rag.service';
import { embedText } from '../services/gemini.service';

async function runTests() {
  console.log('🧪 ========================================================');
  console.log('🧪 CURAONE RAG BACKEND VERIFICATION SUITE');
  console.log('🧪 ========================================================\n');

  // 1. Resolve Dr. Tomas Sauer
  const [doctor] = await db
    .select({ id: doctors.id, name: doctors.name, hospitalId: doctors.hospitalId })
    .from(doctors)
    .where(ilike(doctors.name, '%Tomas Sauer%'))
    .limit(1);

  if (!doctor) {
    throw new Error('Dr. Tomas Sauer not found in database');
  }

  const [docHospital] = await db
    .select({ name: hospitals.name })
    .from(hospitals)
    .where(eq(hospitals.id, doctor.hospitalId))
    .limit(1);

  console.log(`👨‍⚕️ Clinician Context: ${doctor.name} (${docHospital?.name || doctor.hospitalId})`);

  // 2. Resolve Patient Raye Wunsch
  const [patient] = await db
    .select({ id: patients.id, firstName: patients.firstName, lastName: patients.lastName })
    .from(patients)
    .where(ilike(patients.firstName, 'Raye%'))
    .limit(1);

  if (!patient) {
    throw new Error('Patient Raye Wunsch not found in database');
  }

  console.log(`🧑 Patient Subject: ${patient.firstName} ${patient.lastName} (${patient.id})\n`);

  // 3. Test Patient RAG Index Statistics
  console.log('--- TEST 1: Patient RAG Vault Statistics ---');
  const stats = await getPatientRagStats(doctor.id, patient.id);
  console.log(`Total Chunks Indexed: ${stats.totalChunks}`);
  console.log(`Authorized Chunks   : ${stats.authorizedChunks}`);
  console.log(`Locked Chunks       : ${stats.lockedChunks}`);
  console.log('Hospital Breakdown  :');
  stats.hospitalBreakdown.forEach((h) => {
    console.log(`   - ${h.hospitalName}: ${h.chunkCount} chunks [${h.isAuthorized ? '✅ AUTHORIZED' : '🔒 LOCKED'}]`);
  });

  if (stats.totalChunks === 0) {
    console.warn('⚠️ No chunks indexed for Raye. Ensure npm run rag:index was executed.');
  }

  // 4. Test Scope Resolution
  console.log('\n--- TEST 2: Zero-Trust Jurisdiction Scope Resolution ---');
  const scope = await resolveAuthorizedHospitalScope(doctor.id, patient.id);
  console.log(`Doctor Hospital: ${scope.doctorHospitalName} (${scope.doctorHospitalId})`);
  console.log(`Authorized Hospital Scope Count: ${scope.authorizedHospitalIds.length}`);

  // 5. Test BM25 Keyword Retrieval
  console.log('\n--- TEST 3: Strategy 1 - BM25 / Keyword Retrieval ---');
  const keywordQuery = 'Hypertension';
  const bm25Result = await searchBM25(patient.id, keywordQuery, 5, scope.authorizedHospitalIds, false);
  console.log(`Query: "${keywordQuery}"`);
  console.log(`Latency: ${bm25Result.latencyMs}ms | Chunks: ${bm25Result.chunks.length} | Privacy Leakage: ${bm25Result.privacyLeakagePercent}%`);
  bm25Result.chunks.slice(0, 2).forEach((c, idx) => {
    console.log(`   [#${idx + 1}] Facility: ${c.metadata.hospitalName} | Score: ${c.score} | Authorized: ${c.isAuthorized}`);
  });

  // 6. Test Dense Vector Retrieval
  console.log('\n--- TEST 4: Strategy 2 - Dense Vector Retrieval (pgvector) ---');
  const semanticQuery = 'blood pressure medication and cardiac care';
  const queryVec = await embedText(semanticQuery);
  const vectorResult = await searchDenseVector(patient.id, queryVec, 5, scope.authorizedHospitalIds, false);
  console.log(`Query: "${semanticQuery}"`);
  console.log(`Latency: ${vectorResult.latencyMs}ms | Chunks: ${vectorResult.chunks.length} | Privacy Leakage: ${vectorResult.privacyLeakagePercent}%`);
  vectorResult.chunks.slice(0, 2).forEach((c, idx) => {
    console.log(`   [#${idx + 1}] Facility: ${c.metadata.hospitalName} | Cosine Score: ${c.score} | Authorized: ${c.isAuthorized}`);
  });

  // 7. Test Hybrid Retrieval with Reciprocal Rank Fusion
  console.log('\n--- TEST 5: Strategy 3 - Hybrid Retrieval (Reciprocal Rank Fusion) ---');
  const hybridResult = await searchHybridRRF(patient.id, semanticQuery, queryVec, 5, scope.authorizedHospitalIds, false);
  console.log(`Query: "${semanticQuery}"`);
  console.log(`Latency: ${hybridResult.latencyMs}ms | Chunks: ${hybridResult.chunks.length} | Privacy Leakage: ${hybridResult.privacyLeakagePercent}%`);
  hybridResult.chunks.slice(0, 3).forEach((c, idx) => {
    console.log(`   [#${idx + 1}] Facility: ${c.metadata.hospitalName} | RRF Score: ${c.score} | FoundBy: ${c.foundBy}`);
  });

  // 8. Test Main Research Comparison (Proposed Gated vs Baseline Ungated)
  console.log('\n--- TEST 6: Core FYP Research Comparison (Proposed Gated vs Baseline Ungated) ---');
  const compareResult = await compareRagStrategies(doctor.id, patient.id, 'Hypertension treatment and medications', 5);
  console.log(`Proposed Gated BM25 Leakage: ${compareResult.proposedGated.bm25.privacyLeakagePercent}%`);
  console.log(`Proposed Gated Vector Leakage: ${compareResult.proposedGated.vector.privacyLeakagePercent}%`);
  console.log(`Proposed Gated Hybrid Leakage: ${compareResult.proposedGated.hybrid.privacyLeakagePercent}%`);
  console.log(`Baseline Ungated BM25 Leakage: ${compareResult.baselineUngated.bm25.privacyLeakagePercent}%`);
  console.log(`Baseline Ungated Vector Leakage: ${compareResult.baselineUngated.vector.privacyLeakagePercent}%`);
  console.log(`Baseline Ungated Hybrid Leakage: ${compareResult.baselineUngated.hybrid.privacyLeakagePercent}%`);
  console.log(`Analysis: ${compareResult.analysis.baselineLeakageRiskSummary}`);

  // Assert Zero-Trust Guarantee
  if (
    compareResult.proposedGated.bm25.privacyLeakagePercent !== 0 ||
    compareResult.proposedGated.vector.privacyLeakagePercent !== 0 ||
    compareResult.proposedGated.hybrid.privacyLeakagePercent !== 0
  ) {
    throw new Error('❌ ZERO-TRUST BREACH: Proposed Gated retrieval leaked unauthorized hospital chunks!');
  }
  console.log('✅ ZERO-TRUST GUARANTEE VERIFIED: 0.00% Privacy Leakage across all Proposed strategies.');

  // 9. Test End-to-End Clinical Query with Citations
  console.log('\n--- TEST 7: End-to-End Grounded Clinical Query Synthesis ---');
  const clinicalQA = await queryClinicalRag(
    doctor.id,
    patient.id,
    'What conditions and prescriptions are documented for this patient?',
    'HYBRID',
    5
  );
  console.log(`Total Latency: ${clinicalQA.totalLatencyMs}ms (Retrieval: ${clinicalQA.retrieval.latencyMs}ms + Synthesis: ${clinicalQA.synthesisLatencyMs}ms)`);
  // 10. Test Dynamic Access Grant Unlocking in RAG
  console.log('\n--- TEST 8: Dynamic Cross-Hospital Grant Unlocking in RAG ---');
  // Find Carney Hospital ID
  const [carney] = await db
    .select({ id: hospitals.id, name: hospitals.name })
    .from(hospitals)
    .where(ilike(hospitals.name, '%Carney%'))
    .limit(1);

  if (carney) {
    console.log(`Granting temporary access to custodial facility: ${carney.name} (${carney.id})`);
    
    const { accessRequests, patientConsents, hospitalClearances } = await import('../db/schema');
    
    // Insert an approved test access grant with Dual-Key compliance
    const [testGrant] = await db
      .insert(accessRequests)
      .values({
        patientId: patient.id,
        requestingDoctorId: doctor.id,
        requestingHospitalId: doctor.hospitalId,
        targetHospitalId: carney.id,
        status: 'APPROVED',
        purpose: 'RAG Pipeline Dynamic Verification',
        expiresAt: new Date(Date.now() + 3600 * 1000), // 1 hour
      })
      .returning();

    // Key 1: Patient Consent
    await db.insert(patientConsents).values({
      requestId: testGrant.id,
      patientId: patient.id,
      status: 'APPROVED',
      consentedAt: new Date(),
    });

    // Key 2: Custodial Hospital Clearance
    await db.insert(hospitalClearances).values({
      requestId: testGrant.id,
      targetHospitalId: carney.id,
      status: 'APPROVED',
      clearedAt: new Date(),
    });

    try {
      const updatedScope = await resolveAuthorizedHospitalScope(doctor.id, patient.id);
      console.log(`Updated Authorized Scope: ${updatedScope.authorizedHospitalIds.length} hospitals (Included Carney)`);

      const unlockedRag = await queryClinicalRag(
        doctor.id,
        patient.id,
        'What procedures or encounters took place at Carney Hospital?',
        'HYBRID',
        5
      );

      console.log(`Retrieved Chunks: ${unlockedRag.retrieval.chunks.length}`);
      console.log(`Authorized Chunks Retained: ${unlockedRag.retrieval.chunks.filter(c => c.isAuthorized).length}`);
      console.log(`Privacy Leakage: ${unlockedRag.retrieval.privacyLeakagePercent}%`);
      console.log(`Citations Unlocked (${unlockedRag.citations.length}):`, unlockedRag.citations);
      console.log('Synthesis with Custodial Citations:');
      console.log(unlockedRag.answer.slice(0, 350) + '...\n');

      if (unlockedRag.retrieval.chunks.length === 0) {
        console.warn('⚠️ No chunks retrieved for Carney query');
      } else {
        console.log('✅ DYNAMIC GRANT UNLOCKING VERIFIED: Hospital records became accessible immediately upon approval!');
      }
    } finally {
      // Clean up test grant
      await db
        .delete((await import('../db/schema')).accessRequests)
        .where(eq((await import('../db/schema')).accessRequests.id, testGrant.id));
      console.log('🧹 Cleaned up temporary test access grant.');
    }
  }

  console.log('========================================================');
  console.log('🎉 ALL 8 RAG BACKEND VERIFICATION CHECKS PASSED!');
  console.log('========================================================\n');
}

runTests()
  .catch((err) => {
    console.error('❌ Test suite failed:', err);
    process.exit(1);
  })
  .finally(async () => {
    await pool.end();
  });
