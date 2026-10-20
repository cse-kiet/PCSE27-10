import { db, pool } from '../db';
import { clinicalEmbeddings, patients } from '../db/schema';
import { eq } from 'drizzle-orm';
import { buildClinicalChunksForPatient } from '../services/chunking.service';
import { embedBatch } from '../services/gemini.service';

/**
 * Script to index patient clinical encounters into clinical_embeddings
 * Supports single patient or entire cohort indexing with batch embedding.
 * Usage:
 *   npx tsx src/scripts/indexClinicalChunks.ts [patientId]
 */
async function runIndexing() {
  const targetPatientId = process.argv[2];

  console.log('🚀 Starting CuraOne Clinical RAG Ingestion Pipeline...');

  let targetPatients: Array<{ id: string; firstName: string; lastName: string }> = [];

  if (targetPatientId) {
    const [p] = await db
      .select({ id: patients.id, firstName: patients.firstName, lastName: patients.lastName })
      .from(patients)
      .where(eq(patients.id, targetPatientId))
      .limit(1);

    if (!p) {
      console.error(`❌ Patient ID not found: ${targetPatientId}`);
      process.exit(1);
    }
    targetPatients = [p];
    console.log(`🎯 Targeting single patient: ${p.firstName} ${p.lastName} (${p.id})`);
  } else {
    // Index cohort patients (default to first 10 patients or all)
    targetPatients = await db
      .select({ id: patients.id, firstName: patients.firstName, lastName: patients.lastName })
      .from(patients)
      .limit(10); // Index key 10 cohort patients including Raye Wunsch
    console.log(`🎯 Targeting demo cohort of ${targetPatients.length} patients.`);
  }

  let totalIndexedChunks = 0;

  for (const pat of targetPatients) {
    console.log(`\n⏳ Ingesting clinical encounters for ${pat.firstName} ${pat.lastName}...`);

    // 1. Build structured narrative chunks
    const chunks = await buildClinicalChunksForPatient(pat.id);
    if (chunks.length === 0) {
      console.log(`   ⚠️ No clinical encounters found for ${pat.firstName} ${pat.lastName}`);
      continue;
    }

    console.log(`   📄 Prepared ${chunks.length} clinical narrative encounter chunks.`);

    // 2. Remove any prior embeddings for this patient (idempotent re-indexing)
    await db.delete(clinicalEmbeddings).where(eq(clinicalEmbeddings.patientId, pat.id));

    // 3. Generate 768-dim embeddings in batches
    console.log(`   🧠 Generating 768-dimensional embeddings...`);
    const textsToEmbed = chunks.map((c) => c.chunkText);
    const embeddings = await embedBatch(textsToEmbed, 15);

    // 4. Batch insert into database
    console.log(`   💾 Storing vectors and FTS metadata in PostgreSQL...`);
    const rowsToInsert = chunks.map((chunk, idx) => ({
      patientId: chunk.patientId,
      hospitalId: chunk.hospitalId,
      encounterId: chunk.encounterId,
      chunkText: chunk.chunkText,
      embedding: embeddings[idx],
      metadata: chunk.metadata,
    }));

    const batchSize = 50;
    for (let i = 0; i < rowsToInsert.length; i += batchSize) {
      const batch = rowsToInsert.slice(i, i + batchSize);
      await db.insert(clinicalEmbeddings).values(batch as any);
    }

    totalIndexedChunks += rowsToInsert.length;
    console.log(`   ✅ Indexed ${rowsToInsert.length} chunks for ${pat.firstName} ${pat.lastName}`);
  }

  console.log('\n=========================================');
  console.log(`🎉 CLINICAL RAG INGESTION COMPLETE!`);
  console.log(`   Total Patients Indexed: ${targetPatients.length}`);
  console.log(`   Total Clinical Chunks : ${totalIndexedChunks}`);
  console.log('=========================================\n');
}

runIndexing()
  .catch((err) => {
    console.error('❌ Ingestion failed:', err);
    process.exit(1);
  })
  .finally(async () => {
    await pool.end();
  });
