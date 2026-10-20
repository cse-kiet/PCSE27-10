import { db } from '../db';
import { encounters, clinicalEvents, hospitals, patients } from '../db/schema';
import { eq, inArray, desc } from 'drizzle-orm';

export interface ClinicalChunkMetadata {
  hospitalName: string;
  encounterDate: string;
  encounterClass: string;
  description: string;
  reasonDescription: string | null;
  conditions: string[];
  medications: string[];
  procedures: string[];
  allergies: string[];
}

export interface PreparedClinicalChunk {
  patientId: string;
  hospitalId: string;
  encounterId: string;
  chunkText: string;
  metadata: ClinicalChunkMetadata;
}

/**
 * Builds formatted clinical narrative chunks for a specific patient (or all cohort patients).
 * Joins encounter records with associated clinical events to create information-dense,
 * provenance-tagged clinical documents for RAG indexing.
 */
export async function buildClinicalChunksForPatient(patientId: string): Promise<PreparedClinicalChunk[]> {
  // 1. Fetch patient basic info
  const [patient] = await db
    .select({
      id: patients.id,
      firstName: patients.firstName,
      lastName: patients.lastName,
      birthdate: patients.birthdate,
      gender: patients.gender,
    })
    .from(patients)
    .where(eq(patients.id, patientId))
    .limit(1);

  if (!patient) return [];

  // 2. Fetch all encounters for this patient with hospital details
  const encounterRows = await db
    .select({
      id: encounters.id,
      patientId: encounters.patientId,
      hospitalId: encounters.hospitalId,
      startDate: encounters.startDate,
      endDate: encounters.endDate,
      encounterClass: encounters.encounterClass,
      description: encounters.description,
      reasonDescription: encounters.reasonDescription,
      hospitalName: hospitals.name,
      hospitalCity: hospitals.city,
      hospitalState: hospitals.state,
    })
    .from(encounters)
    .leftJoin(hospitals, eq(encounters.hospitalId, hospitals.id))
    .where(eq(encounters.patientId, patientId))
    .orderBy(desc(encounters.startDate));

  if (encounterRows.length === 0) return [];

  const encounterIds = encounterRows.map((e) => e.id);

  // 3. Fetch all clinical events attached to these encounters
  const eventRows = await db
    .select({
      encounterId: clinicalEvents.encounterId,
      eventType: clinicalEvents.eventType,
      code: clinicalEvents.code,
      description: clinicalEvents.description,
      reasonDescription: clinicalEvents.reasonDescription,
    })
    .from(clinicalEvents)
    .where(inArray(clinicalEvents.encounterId, encounterIds));

  // Group events by encounterId
  const eventsByEncounter = new Map<string, typeof eventRows>();
  for (const event of eventRows) {
    if (!event.encounterId) continue;
    const list = eventsByEncounter.get(event.encounterId) || [];
    list.push(event);
    eventsByEncounter.set(event.encounterId, list);
  }

  const patientFullName = `${patient.firstName} ${patient.lastName}`;
  const dobStr = patient.birthdate ? new Date(patient.birthdate).toISOString().split('T')[0] : 'Unknown';

  const preparedChunks: PreparedClinicalChunk[] = [];

  for (const enc of encounterRows) {
    const encEvents = eventsByEncounter.get(enc.id) || [];

    const conditions: string[] = [];
    const medications: string[] = [];
    const procedures: string[] = [];
    const allergies: string[] = [];
    const immunizationsAndPlans: string[] = [];

    for (const ev of encEvents) {
      const desc = ev.description;
      if (ev.eventType === 'CONDITION') conditions.push(desc);
      else if (ev.eventType === 'MEDICATION') medications.push(desc);
      else if (ev.eventType === 'PROCEDURE') procedures.push(desc);
      else if (ev.eventType === 'ALLERGY') allergies.push(desc);
      else immunizationsAndPlans.push(`${ev.eventType}: ${desc}`);
    }

    const encDateStr = enc.startDate ? new Date(enc.startDate).toISOString().split('T')[0] : 'Undated';
    const hospName = enc.hospitalName || 'Regional Hospital Network';

    // Assemble structured clinical narrative
    const lines: string[] = [];
    lines.push(`[CUSTODIAL VAULT: ${hospName} | DATE: ${encDateStr}]`);
    lines.push(`Patient: ${patientFullName} (DOB: ${dobStr}, Gender: ${patient.gender || 'Unknown'})`);
    lines.push(`Encounter Type: ${enc.encounterClass || 'Clinical Visit'}${enc.description ? ` - ${enc.description}` : ''}`);
    if (enc.reasonDescription) {
      lines.push(`Chief Complaint / Reason for Visit: ${enc.reasonDescription}`);
    }
    if (conditions.length > 0) {
      lines.push(`Diagnoses & Clinical Conditions: ${conditions.join(', ')}`);
    }
    if (medications.length > 0) {
      lines.push(`Prescriptions & Active Medications: ${medications.join(', ')}`);
    }
    if (procedures.length > 0) {
      lines.push(`Procedures Performed: ${procedures.join(', ')}`);
    }
    if (allergies.length > 0) {
      lines.push(`Documented Allergies: ${allergies.join(', ')}`);
    }
    if (immunizationsAndPlans.length > 0) {
      lines.push(`Preventative Care & Plans: ${immunizationsAndPlans.join(', ')}`);
    }

    const chunkText = lines.join('\n');

    preparedChunks.push({
      patientId: enc.patientId,
      hospitalId: enc.hospitalId,
      encounterId: enc.id,
      chunkText,
      metadata: {
        hospitalName: hospName,
        encounterDate: encDateStr,
        encounterClass: enc.encounterClass || 'Visit',
        description: enc.description || 'Clinical Encounter',
        reasonDescription: enc.reasonDescription,
        conditions,
        medications,
        procedures,
        allergies,
      },
    });
  }

  return preparedChunks;
}
