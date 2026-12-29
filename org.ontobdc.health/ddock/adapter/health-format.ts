/** The entity types of the groups of the Health panel. */
const TYPE_BASE = 'http://datacenter.app.br/ontology/domain/health/taxonomy/type.ttl#';
export const PATIENT_ENTITY_TYPE = `${TYPE_BASE}Patient`;
export const PRACTITIONER_ENTITY_TYPE = `${TYPE_BASE}Practitioner`;
export const APPOINTMENT_ENTITY_TYPE = `${TYPE_BASE}Appointment`;
export const CLINICAL_ENCOUNTER_ENTITY_TYPE = `${TYPE_BASE}ClinicalEncounter`;
export const CLINICAL_EXAM_ENTITY_TYPE = `${TYPE_BASE}ClinicalExam`;
export const PRESCRIPTION_ENTITY_TYPE = `${TYPE_BASE}Prescription`;

/** The identifiers the ontobdc commands take for those types. */
export const PATIENT_IDENTIFIER = 'patient';
export const PRACTITIONER_IDENTIFIER = 'practitioner';
export const APPOINTMENT_IDENTIFIER = 'appointment';
export const CLINICAL_ENCOUNTER_IDENTIFIER = 'clinical_encounter';
export const CLINICAL_EXAM_IDENTIFIER = 'clinical_exam';
export const PRESCRIPTION_IDENTIFIER = 'prescription';

export const PATIENT_SEXES = ['female', 'male', 'other', 'unknown'] as const;
export type PatientSex = (typeof PATIENT_SEXES)[number];

export const BLOOD_TYPES = ['a_positive', 'a_negative', 'b_positive', 'b_negative', 'ab_positive', 'ab_negative', 'o_positive', 'o_negative', 'unknown'] as const;
export type BloodType = (typeof BLOOD_TYPES)[number];

export const PRACTITIONER_STATUSES = ['active', 'inactive'] as const;
export type PractitionerStatus = (typeof PRACTITIONER_STATUSES)[number];

export const APPOINTMENT_KINDS = ['consultation', 'exam', 'procedure', 'other'] as const;
export type AppointmentKind = (typeof APPOINTMENT_KINDS)[number];

export const APPOINTMENT_STATUSES = ['scheduled', 'confirmed', 'completed', 'canceled', 'no_show'] as const;
export type AppointmentStatus = (typeof APPOINTMENT_STATUSES)[number];

export const EXAM_KINDS = ['ultrasound', 'imaging', 'laboratory', 'cardiology', 'pathology', 'other'] as const;
export type ExamKind = (typeof EXAM_KINDS)[number];

export const EXAM_STATUSES = ['requested', 'scheduled', 'performed', 'reported', 'delivered', 'canceled'] as const;
export type ExamStatus = (typeof EXAM_STATUSES)[number];

export const PRESCRIPTION_STATUSES = ['active', 'completed', 'canceled'] as const;
export type PrescriptionStatus = (typeof PRESCRIPTION_STATUSES)[number];

export const isPatientSex = (value: string): value is PatientSex =>
  (PATIENT_SEXES as readonly string[]).includes(value);

export const isBloodType = (value: string): value is BloodType =>
  (BLOOD_TYPES as readonly string[]).includes(value);

export const isPractitionerStatus = (value: string): value is PractitionerStatus =>
  (PRACTITIONER_STATUSES as readonly string[]).includes(value);

export const isAppointmentKind = (value: string): value is AppointmentKind =>
  (APPOINTMENT_KINDS as readonly string[]).includes(value);

export const isAppointmentStatus = (value: string): value is AppointmentStatus =>
  (APPOINTMENT_STATUSES as readonly string[]).includes(value);

export const isExamKind = (value: string): value is ExamKind =>
  (EXAM_KINDS as readonly string[]).includes(value);

export const isExamStatus = (value: string): value is ExamStatus =>
  (EXAM_STATUSES as readonly string[]).includes(value);

export const isPrescriptionStatus = (value: string): value is PrescriptionStatus =>
  (PRESCRIPTION_STATUSES as readonly string[]).includes(value);
