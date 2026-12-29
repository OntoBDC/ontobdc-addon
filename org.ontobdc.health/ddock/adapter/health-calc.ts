import type { EntityGroup } from '@/ontobdc/shared/domain/model/entity';
import {
  appointmentsOf,
  dateOfDateTime,
  encountersOf,
  examsOf,
  patientsOf,
  practitionersOf,
  prescriptionsOf,
  requiredAppointmentStatus,
  requiredDateTime,
  requiredExamStatus,
  requiredPractitionerStatus,
  requiredPrescriptionStatus,
  todayAsDate,
} from '@/addon/org.ontobdc.health/ddock/adapter/health-read';

export type ClinicSummary = {
  patients: number;
  appointmentsToday: number;
  openAppointments: number;
  encounters: number;
  examsAwaitingReport: number;
  activePrescriptions: number;
  activePractitioners: number;
};

/** The counts of the clinic, for the summary of the panel. */
export function clinicSummary(datasets: EntityGroup[]): ClinicSummary {
  const today = todayAsDate();
  const appointments = appointmentsOf(datasets);
  return {
    patients: patientsOf(datasets).length,
    appointmentsToday: appointments.filter((item) => dateOfDateTime(requiredDateTime(item, 'scheduled_at')) === today).length,
    openAppointments: appointments.filter((item) => {
      const status = requiredAppointmentStatus(item);
      return status === 'scheduled' || status === 'confirmed';
    }).length,
    encounters: encountersOf(datasets).length,
    examsAwaitingReport: examsOf(datasets).filter((item) => requiredExamStatus(item) === 'performed').length,
    activePrescriptions: prescriptionsOf(datasets).filter((item) => requiredPrescriptionStatus(item) === 'active').length,
    activePractitioners: practitionersOf(datasets).filter((item) => requiredPractitionerStatus(item) === 'active').length,
  };
}
