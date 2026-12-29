import { encounterDialog } from '@/addon/org.ontobdc.health/ddock/adapter/health-dialog';
import {
  APPOINTMENT_ENTITY_TYPE,
  CLINICAL_ENCOUNTER_ENTITY_TYPE,
  CLINICAL_ENCOUNTER_IDENTIFIER,
} from '@/addon/org.ontobdc.health/ddock/adapter/health-format';
import {
  dateOfDateTime,
  encountersOf,
  locate,
  optionalValue,
  requiredAppointmentStatus,
  requiredDateTime,
  requiredId,
  titleOf,
} from '@/addon/org.ontobdc.health/ddock/adapter/health-read';
import { createEntity, ensureDataset, refreshEntities } from '@/addon/org.ontobdc.health/ddock/adapter/health-write';
import { showBusy } from '@/ontobdc/shared/adapter/busy';
import { failureMessage } from '@/ontobdc/shared/adapter/command-request';
import { EntityRepository } from '@/ontobdc/shared/adapter/entity-repository';
import { eventBus, type AppEvent } from '@/ontobdc/shared/adapter/event-bus';
import type { AppEventMap } from '@/ontobdc/shared/domain/model/event';
import type { ListenerMetadata } from '@/ontobdc/shared/domain/model/listener';
import { translate } from '@/ontobdc/shared/plugin/i18n';

const EVENT = 'presentation.health.encounter.from.appointment.requested';
const SOURCE = 'health_on_encounter_from_appointment_requested';
type Payload = AppEventMap[typeof EVENT];

export class OnHealthEncounterFromAppointmentRequested {
  static readonly METADATA: ListenerMetadata = {
    id: SOURCE,
    logical_component: 'health',
    description: 'Asks for the chief complaint and creates a clinical record linked to the appointment.',
    arguments: [
      {
        listen: [EVENT],
        valued: true,
        parameter: 'id',
        description: 'Global id of the appointment the clinical record fulfills.',
        type: 'str',
      },
    ],
  };

  private readonly payload: Payload | undefined;

  constructor(event: AppEvent) {
    this.payload = event.payload as Payload | undefined;
  }

  async run(): Promise<void> {
    const id = this.payload?.id;
    if (!id) throw new Error('The encounter request carries no appointment id.');

    const datasets = EntityRepository.getInstance().all();
    const { dataset, item } = locate(datasets, id);
    if (!dataset.entityTypes.includes(APPOINTMENT_ENTITY_TYPE)) throw new Error(`The entity ${id} is not an appointment.`);
    const status = requiredAppointmentStatus(item);
    if (status !== 'confirmed' && status !== 'completed') {
      throw new Error(`The appointment ${titleOf(item)} is ${status} and cannot open a clinical record.`);
    }
    if (encountersOf(datasets).some((encounter) => optionalValue(encounter, 'appointment') === item.id)) {
      throw new Error(`The appointment ${titleOf(item)} already has a clinical record.`);
    }

    const answer = await encounterDialog({
      title: translate('health.encounter.title', { name: titleOf(item) }),
      confirmLabel: translate('health.encounter.confirm'),
    });
    if (!answer) return;

    const done = showBusy(translate('health.busy.saving'));
    try {
      await ensureDataset(CLINICAL_ENCOUNTER_IDENTIFIER, CLINICAL_ENCOUNTER_ENTITY_TYPE, SOURCE);
      await createEntity(CLINICAL_ENCOUNTER_IDENTIFIER, {
        title: titleOf(item),
        patient: requiredId(item, 'patient'),
        practitioner: requiredId(item, 'practitioner'),
        appointment: item.id,
        encounter_date: dateOfDateTime(requiredDateTime(item, 'scheduled_at')),
        chief_complaint: answer.chiefComplaint,
      }, SOURCE);
      await refreshEntities(SOURCE);
    } catch (error) {
      eventBus.publish('presentation.exception.listener.raised', SOURCE, { message: failureMessage(error) });
    } finally {
      done();
    }
  }
}
