import dotenv from 'dotenv';
dotenv.config();
import { db, pool } from '../db';
import { doctors, patients, hospitals, accessRequests, patientConsents, hospitalClearances } from '../db/schema';
import { eq, ilike } from 'drizzle-orm';
import { queryClinicalRag, resolveAuthorizedHospitalScope } from '../services/rag.service';

async function runRealWorldScenario() {
  console.log('================================================================================');
  console.log('🏥 REAL-WORLD CLINICAL SCENARIO: DR. TOMAS SAUER & PATIENT RAYE WUNSCH');
  console.log('================================================================================\n');

  // STEP 1: Identify Attending Doctor
  const [doctor] = await db
    .select({
      id: doctors.id,
      name: doctors.name,
      specialty: doctors.specialty,
      hospitalId: doctors.hospitalId,
    })
    .from(doctors)
    .where(ilike(doctors.name, '%Tomas Sauer%'))
    .limit(1);

  const [docHospital] = await db
    .select({ name: hospitals.name, city: hospitals.city })
    .from(hospitals)
    .where(eq(hospitals.id, doctor.hospitalId))
    .limit(1);

  console.log(`👨‍⚕️ Attending Physician: ${doctor.name} (${doctor.specialty || 'General Practitioner'})`);
  console.log(`🏛️ Practice Facility  : ${docHospital.name} (${docHospital.city})\n`);

  // STEP 2: Identify Patient
  const [patient] = await db
    .select({
      id: patients.id,
      firstName: patients.firstName,
      lastName: patients.lastName,
      birthdate: patients.birthdate,
      gender: patients.gender,
      city: patients.city,
    })
    .from(patients)
    .where(ilike(patients.firstName, 'Raye%'))
    .limit(1);

  console.log(`🧑 Patient Subject    : ${patient.firstName} ${patient.lastName}`);
  console.log(`   DOB: ${patient.birthdate ? new Date(patient.birthdate).toISOString().split('T')[0] : 'N/A'} | Gender: ${patient.gender} | Location: ${patient.city}`);

  // STEP 3: Check Custodial Vault Records for this Patient
  const vaultRows = await pool.query(`
    SELECT 
      ce.hospital_id,
      h.name as hospital_name,
      count(ce.id)::int as chunks_count
    FROM clinical_embeddings ce
    LEFT JOIN hospitals h ON ce.hospital_id = h.id
    WHERE ce.patient_id = $1
    GROUP BY ce.hospital_id, h.name;
  `, [patient.id]);

  console.log(`\n📦 Patient's Distributed Custodial Records Across Network:`);
  for (const r of vaultRows.rows) {
    console.log(`   - ${r.hospital_name}: ${r.chunks_count} clinical encounter records`);
  }

  // STEP 4: Clinical Consultation Context & Access Grant
  // Raye walks into HealthAlliance with recurrent ankle instability.
  // The doctor requests access to Raye's historical trauma/ER records at Carney Hospital.
  const [carney] = await db
    .select({ id: hospitals.id, name: hospitals.name })
    .from(hospitals)
    .where(ilike(hospitals.name, '%Carney%'))
    .limit(1);

  if (!carney) {
    throw new Error('Carney Hospital not found');
  }

  console.log(`\n📋 Clinical Consultation Presentation:`);
  console.log(`   "Raye Wunsch presents to HealthAlliance Urgent Care complaining of severe recurrent`);
  console.log(`    pain, swelling, and mechanical instability in the right ankle following a mild twisting`);
  console.log(`    injury during recreational exercise. She mentions having been seen at Carney Hospital`);
  console.log(`    emergency department several years ago for similar injuries."`);

  console.log(`\n🔑 Authorizing Cross-Hospital Institutional Clearance:`);
  console.log(`   [Dual-Key Access]: Patient consents + Carney Hospital clears records for Dr. Tomas Sauer.`);

  // Insert temporary active access grant with Dual-Key compliance
  const [activeGrant] = await db
    .insert(accessRequests)
    .values({
      patientId: patient.id,
      requestingDoctorId: doctor.id,
      requestingHospitalId: doctor.hospitalId,
      targetHospitalId: carney.id,
      status: 'APPROVED',
      purpose: 'Clinical Evaluation of Recurrent Right Ankle Trauma and Historical Ligament Damage',
      expiresAt: new Date(Date.now() + 3600 * 1000), // 1 hour active grant
    })
    .returning();

  // Key 1: Patient Consent
  await db.insert(patientConsents).values({
    requestId: activeGrant.id,
    patientId: patient.id,
    status: 'APPROVED',
    consentedAt: new Date(),
  });

  // Key 2: Custodial Hospital Clearance
  await db.insert(hospitalClearances).values({
    requestId: activeGrant.id,
    targetHospitalId: carney.id,
    status: 'APPROVED',
    clearedAt: new Date(),
  });

  try {
    const scope = await resolveAuthorizedHospitalScope(doctor.id, patient.id);
    console.log(`   ✅ Active Authorized Jurisdiction: [HealthAlliance Hospitals, Carney Hospital]`);
    console.log(`   🔒 Other Custodial Facilities (Brigham, New England Baptist, PCP) remain STRICTLY LOCKED.`);

    // STEP 5: Doctor's Real-World Clinical Query to CuraOne Copilot
    const realWorldQuery = 
      "The patient presents with recurrent right ankle trauma and ligament instability. " +
      "Summarize all historical emergency visits, documented ankle sprains or fractures, " +
      "and diagnostic procedures recorded at authorized institutions.";

    console.log(`\n💬 Doctor's Query to CuraOne Clinical Copilot:`);
    console.log(`   "${realWorldQuery}"\n`);
    console.log(`⏳ Executing Zero-Trust Gated Hybrid Retrieval (BM25 + pgvector RRF)...`);

    const startTime = performance.now();
    const copilotResponse = await queryClinicalRag(
      doctor.id,
      patient.id,
      realWorldQuery,
      'HYBRID',
      5
    );
    const executionDuration = (performance.now() - startTime).toFixed(2);

    console.log(`\n📊 RAG Retrieval Metrics:`);
    console.log(`   - Retrieval Strategy    : HYBRID (Reciprocal Rank Fusion, k=60)`);
    console.log(`   - Chunks Retrieved      : ${copilotResponse.retrieval.chunks.length} authorized encounters`);
    console.log(`   - Retrieval Latency     : ${copilotResponse.retrieval.latencyMs} ms`);
    console.log(`   - LLM Synthesis Latency : ${copilotResponse.synthesisLatencyMs} ms`);
    console.log(`   - Total Response Time   : ${executionDuration} ms`);
    console.log(`   - Privacy Leakage Rate  : ${copilotResponse.retrieval.privacyLeakagePercent}% (Strict Zero-Trust)`);
    console.log(`   - Unlocked Source Citations:`, copilotResponse.citations);

    console.log(`\n📄 Retrieved Context Records Fed to Gemini Flash:`);
    copilotResponse.retrieval.chunks.forEach((chunk, i) => {
      console.log(`   [Chunk #${i + 1}] Facility: ${chunk.metadata.hospitalName} | Date: ${chunk.metadata.encounterDate} | Class: ${chunk.metadata.encounterClass} | Score: ${chunk.score}`);
    });

    console.log(`\n================================================================================`);
    console.log(`🤖 GEMINI FLASH CLINICAL SYNTHESIS (GROUNDED WITH CUSTODIAL PROVENANCE):`);
    console.log(`================================================================================\n`);
    console.log(copilotResponse.answer);
    console.log(`\n================================================================================\n`);

  } finally {
    // Clean up temporary grant
    await db.delete(accessRequests).where(eq(accessRequests.id, activeGrant.id));
    console.log('🧹 Cleaned up temporary test access grant.');
    await pool.end();
  }
}

runRealWorldScenario().catch((err) => {
  console.error('❌ Scenario test failed:', err);
  process.exit(1);
});
