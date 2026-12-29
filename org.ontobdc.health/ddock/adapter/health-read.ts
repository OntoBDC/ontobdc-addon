import type { EntityGroup, EntityItem } from '@/ontobdc/shared/domain/model/entity';
import {
  APPOINTMENT_ENTITY_TYPE,
  CLINICAL_ENCOUNTER_ENTITY_TYPE,
  CLINICAL_EXAM_ENTITY_TYPE,
  PATIENT_ENTITY_TYPE,
  PRACTITIONER_ENTITY_TYPE,
  PRESCRIPTION_ENTITY_TYPE,
  isAppointmentKind,
  isAppointmentStatus,
  isBloodType,
  isExamKind,
  isExamStatus,
  isPatientSex,
  isPractitionerStatus,
  isPrescriptionStatus,
  type AppointmentKind,
  type AppointmentStatus,
  type BloodType,
  type ExamKind,
  type ExamStatus,
  type PatientSex,
  type PractitionerStatus,
  type PrescriptionStatus,
} from '@/addon/org.ontobdc.health/ddock/adapter/health-format';

export const titleOf = (item: EntityItem): string => item.name || item.id;

/** The first value of a field, or an empty string when the field is absent or empty. */
export const optionalValue = (item: EntityItem, name: string): string =>
  item.fields.find((field) => field.name === name)?.values[0]?.trim() ?? '';

/** Every value of a field. */
export const valuesOf = (item: EntityItem, name: string): string[] =>
  (item.fields.find((field) => field.name === name)?.values ?? []).map((value) => value.trim()).filter(Boolean);

/** The first value of a required field. A missing or empty value is an error. */
export const requiredValue = (item: EntityItem, name: string): string => {
  const value = optionalValue(item, name);
  if (!value) throw new Error(`The entity ${titleOf(item)} (${item.id}) has no ${name}.`);
  return value;
};

/** The global id a required reference field holds. */
export const requiredId = (item: EntityItem, name: string): string => {
  const values = valuesOf(item, name);
  if (values.length === 0) throw new Error(`The entity ${titleOf(item)} (${item.id}) has no ${name}.`);
  if (values.length > 1) throw new Error(`The entity ${titleOf(item)} (${item.id}) has more than one ${name}.`);
  return values[0];
};

export const requiredDate = (item: EntityItem, name: string): string => {
  const value = requiredValue(item, name);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) throw new Error(`The entity ${titleOf(item)} (${item.id}) has a ${name} that is not yyyy-mm-dd: ${value}.`);
  return value;
};

export const optionalDate = (item: EntityItem, name: string): string => {
  const value = optionalValue(item, name);
  if (!value) return '';
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) throw new Error(`The entity ${titleOf(item)} (${item.id}) has a ${name} that is not yyyy-mm-dd: ${value}.`);
  return value;
};

export const requiredDateTime = (item: EntityItem, name: string): string => {
  const value = requiredValue(item, name);
  if (!/^\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}/.test(value)) {
    throw new Error(`The entity ${titleOf(item)} (${item.id}) has a ${name} that is not a date and time: ${value}.`);
  }
  return value;
};

export const optionalInteger = (item: EntityItem, name: string): number | null => {
  const raw = optionalValue(item, name);
  if (!raw) return null;
  if (!/^-?\d+$/.test(raw)) throw new Error(`The entity ${titleOf(item)} (${item.id}) has a ${name} that is not an integer: ${raw}.`);
  return Number(raw);
};

export const optionalPatientSex = (item: EntityItem): PatientSex | '' => {
  const value = optionalValue(item, 'sex');
  if (!value) return '';
  if (!isPatientSex(value)) throw new Error(`The entity ${titleOf(item)} (${item.id}) has an unknown sex: ${value}.`);
  return value;
};

export const optionalBloodType = (item: EntityItem): BloodType | '' => {
  const value = optionalValue(item, 'blood_type');
  if (!value) return '';
  if (!isBloodType(value)) throw new Error(`The entity ${titleOf(item)} (${item.id}) has an unknown blood type: ${value}.`);
  return value;
};

export const requiredPractitionerStatus = (item: EntityItem): PractitionerStatus => {
  const value = requiredValue(item, 'status');
  if (!isPractitionerStatus(value)) throw new Error(`The entity ${titleOf(item)} (${item.id}) has an unknown status: ${value}.`);
  return value;
};

export const requiredAppointmentKind = (item: EntityItem): AppointmentKind => {
  const value = requiredValue(item, 'kind');
  if (!isAppointmentKind(value)) throw new Error(`The entity ${titleOf(item)} (${item.id}) has an unknown kind: ${value}.`);
  return value;
};

export const requiredAppointmentStatus = (item: EntityItem): AppointmentStatus => {
  const value = requiredValue(item, 'status');
  if (!isAppointmentStatus(value)) throw new Error(`The entity ${titleOf(item)} (${item.id}) has an unknown status: ${value}.`);
  return value;
};

export const requiredExamKind = (item: EntityItem): ExamKind => {
  const value = requiredValue(item, 'exam_kind');
  if (!isExamKind(value)) throw new Error(`The entity ${titleOf(item)} (${item.id}) has an unknown exam kind: ${value}.`);
  return value;
};

export const requiredExamStatus = (item: EntityItem): ExamStatus => {
  const value = requiredValue(item, 'exam_status');
  if (!isExamStatus(value)) throw new Error(`The entity ${titleOf(item)} (${item.id}) has an unknown exam status: ${value}.`);
  return value;
};

export const requiredPrescriptionStatus = (item: EntityItem): PrescriptionStatus => {
  const value = requiredValue(item, 'status');
  if (!isPrescriptionStatus(value)) throw new Error(`The entity ${titleOf(item)} (${item.id}) has an unknown status: ${value}.`);
  return value;
};

export const itemsOf = (datasets: EntityGroup[], entityType: string): EntityItem[] =>
  datasets.filter((dataset) => dataset.entityTypes.includes(entityType)).flatMap((dataset) => dataset.items);

export const datasetOf = (datasets: EntityGroup[], entityType: string): EntityGroup | undefined =>
  datasets.find((dataset) => dataset.entityTypes.includes(entityType));

export const patientsOf = (datasets: EntityGroup[]): EntityItem[] => itemsOf(datasets, PATIENT_ENTITY_TYPE);
export const practitionersOf = (datasets: EntityGroup[]): EntityItem[] => itemsOf(datasets, PRACTITIONER_ENTITY_TYPE);
export const appointmentsOf = (datasets: EntityGroup[]): EntityItem[] => itemsOf(datasets, APPOINTMENT_ENTITY_TYPE);
export const encountersOf = (datasets: EntityGroup[]): EntityItem[] => itemsOf(datasets, CLINICAL_ENCOUNTER_ENTITY_TYPE);
export const examsOf = (datasets: EntityGroup[]): EntityItem[] => itemsOf(datasets, CLINICAL_EXAM_ENTITY_TYPE);
export const prescriptionsOf = (datasets: EntityGroup[]): EntityItem[] => itemsOf(datasets, PRESCRIPTION_ENTITY_TYPE);

export const locate = (datasets: EntityGroup[], id: string): { dataset: EntityGroup; item: EntityItem } => {
  for (const dataset of datasets) {
    const item = dataset.items.find((candidate) => candidate.id === id);
    if (item) return { dataset, item };
  }
  throw new Error(`The container has no entity ${id}.`);
};

export const named = (datasets: EntityGroup[], id: string): string => {
  for (const dataset of datasets) {
    const item = dataset.items.find((candidate) => candidate.id === id);
    if (item) return titleOf(item);
  }
  return id;
};

/** Today as `yyyy-mm-dd` in the local calendar. */
export const todayAsDate = (): string => {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
};

/** The calendar date of a date-time value. */
export const dateOfDateTime = (value: string): string => {
  if (!/^\d{4}-\d{2}-\d{2}/.test(value)) throw new Error(`The date and time ${value} has no yyyy-mm-dd date.`);
  return value.slice(0, 10);
};

export const formatDate = (date: string, locale: string): string => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) throw new Error(`The date ${date} is not yyyy-mm-dd.`);
  const [year, month, day] = date.split('-').map(Number);
  return new Intl.DateTimeFormat(locale, { dateStyle: 'short' }).format(new Date(year, month - 1, day));
};

export const formatDateTime = (value: string, locale: string): string => {
  const parsed = new Date(value.includes('T') ? value : value.replace(' ', 'T'));
  if (Number.isNaN(parsed.getTime())) throw new Error(`The date and time ${value} cannot be read.`);
  return new Intl.DateTimeFormat(locale, { dateStyle: 'short', timeStyle: 'short' }).format(parsed);
};

/** The allergies and alerts of a patient, joined for the listing. */
export const allergiesOf = (item: EntityItem): string => valuesOf(item, 'allergies').join(', ');
