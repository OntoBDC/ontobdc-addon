/**
 * The events of the Health addon and the data each one carries. The addon adds
 * them to the event map of the application (`AppEventMap`) from here, so the core
 * does not know the addon: it only needs this file to be part of the build.
 */
export type HealthEvents = {
  /** The person asked to change the status of an appointment. */
  'presentation.health.appointment.status.requested': { id: string; status: 'confirmed' | 'completed' | 'canceled' | 'no_show' };
  /** The person asked to open a clinical record from an appointment. */
  'presentation.health.encounter.from.appointment.requested': { id: string };
  /** The person asked to change the status of a clinical exam. */
  'presentation.health.exam.status.requested': { id: string; status: 'scheduled' | 'performed' | 'reported' | 'delivered' | 'canceled' };
  /** The person asked to change the status of a prescription. */
  'presentation.health.prescription.status.requested': { id: string; status: 'completed' | 'canceled' };
};

declare module '@/ontobdc/shared/domain/model/event' {
  // eslint-disable-next-line @typescript-eslint/no-empty-object-type
  interface AppEventMap extends HealthEvents {}
}
