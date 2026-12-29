import type { EntityGroup, EntityItem } from '@/ontobdc/shared/domain/model/entity';
import {
  appointmentsOf,
  encountersOf,
  examsOf,
  optionalBloodType,
  optionalDate,
  optionalInteger,
  optionalPatientSex,
  optionalValue,
  patientsOf,
  practitionersOf,
  prescriptionsOf,
  requiredAppointmentKind,
  requiredAppointmentStatus,
  requiredDate,
  requiredDateTime,
  requiredExamKind,
  requiredExamStatus,
  requiredId,
  requiredPractitionerStatus,
  requiredPrescriptionStatus,
  requiredValue,
  titleOf,
} from '@/addon/org.ontobdc.health/ddock/adapter/health-read';

/**
 * What is wrong with each patient, practitioner, appointment, encounter, exam and prescription of the container, by its id;
 * an entity with nothing wrong is not in it. The panel marks them, so that each one can be opened and corrected.
 */
export function problemsOf(datasets: EntityGroup[]): Map<string, string> {
  const problems = new Map<string, string>();
  const patients = patientsOf(datasets);
  const practitioners = practitionersOf(datasets);
  const appointments = appointmentsOf(datasets);
  const encounters = encountersOf(datasets);

  const check = (item: EntityItem, read: () => void): void => {
    try {
      read();
    } catch (error) {
      problems.set(item.id, error instanceof Error ? error.message : String(error));
    }
  };

  const requireKnown = (item: EntityItem, field: string, known: EntityItem[], kind: string): void => {
    const id = requiredId(item, field);
    if (!known.some((candidate) => candidate.id === id)) {
      throw new Error(`The entity ${titleOf(item)} (${item.id}) names the ${kind} ${id}, which the container does not have.`);
    }
  };

  const optionalKnown = (item: EntityItem, field: string, known: EntityItem[], kind: string): void => {
    const id = optionalValue(item, field);
    if (!id) return;
    if (!known.some((candidate) => candidate.id === id)) {
      throw new Error(`The entity ${titleOf(item)} (${item.id}) names the ${kind} ${id}, which the container does not have.`);
    }
  };

  for (const item of patients) {
    check(item, () => {
      optionalPatientSex(item);
      optionalBloodType(item);
      optionalDate(item, 'birth_date');
    });
  }
  for (const item of practitioners) {
    check(item, () => {
      requiredPractitionerStatus(item);
    });
  }
  for (const item of appointments) {
    check(item, () => {
      requireKnown(item, 'patient', patients, 'patient');
      requireKnown(item, 'practitioner', practitioners, 'practitioner');
      requiredDateTime(item, 'scheduled_at');
      requiredAppointmentKind(item);
      requiredAppointmentStatus(item);
      const duration = optionalInteger(item, 'duration');
      if (duration !== null && !(duration > 0)) {
        throw new Error(`The entity ${titleOf(item)} (${item.id}) has a duration that is not greater than zero: ${duration}.`);
      }
    });
  }
  for (const item of encounters) {
    check(item, () => {
      requireKnown(item, 'patient', patients, 'patient');
      requireKnown(item, 'practitioner', practitioners, 'practitioner');
      optionalKnown(item, 'appointment', appointments, 'appointment');
      requiredDate(item, 'encounter_date');
    });
  }
  for (const item of examsOf(datasets)) {
    check(item, () => {
      requireKnown(item, 'patient', patients, 'patient');
      requireKnown(item, 'practitioner', practitioners, 'practitioner');
      optionalKnown(item, 'requesting_practitioner', practitioners, 'practitioner');
      optionalKnown(item, 'clinical_encounter', encounters, 'clinical encounter');
      requiredExamKind(item);
      requiredExamStatus(item);
      optionalDate(item, 'performed_date');
    });
  }
  for (const item of prescriptionsOf(datasets)) {
    check(item, () => {
      requireKnown(item, 'patient', patients, 'patient');
      requireKnown(item, 'practitioner', practitioners, 'practitioner');
      optionalKnown(item, 'clinical_encounter', encounters, 'clinical encounter');
      requiredDate(item, 'issued_date');
      requiredValue(item, 'medication');
      requiredPrescriptionStatus(item);
    });
  }
  return problems;
}
