import { confirmActionDialog } from '@/addon/org.ontobdc.health/ddock/adapter/health-dialog';
import { APPOINTMENT_ENTITY_TYPE } from '@/addon/org.ontobdc.health/ddock/adapter/health-format';
import { locate, requiredAppointmentStatus, titleOf } from '@/addon/org.ontobdc.health/ddock/adapter/health-read';
import { refreshEntities, updateEntity } from '@/addon/org.ontobdc.health/ddock/adapter/health-write';
import { showBusy } from '@/ontobdc/shared/adapter/busy';
import { failureMessage } from '@/ontobdc/shared/adapter/command-request';
import { EntityRepository } from '@/ontobdc/shared/adapter/entity-repository';
import { eventBus, type AppEvent } from '@/ontobdc/shared/adapter/event-bus';
import type { AppEventMap } from '@/ontobdc/shared/domain/model/event';
import type { ListenerMetadata } from '@/ontobdc/shared/domain/model/listener';
import { translate, type MessageKey } from '@/ontobdc/shared/plugin/i18n';

const EVENT = 'presentation.health.appointment.status.requested';
const SOURCE = 'health_on_appointment_status_requested';
type Payload = AppEventMap[typeof EVENT];

const ALLOWED: Record<string, readonly string[]> = {
  scheduled: ['confirmed', 'completed', 'canceled', 'no_show'],
  confirmed: ['completed', 'canceled', 'no_show'],
};

export class OnHealthAppointmentStatusRequested {
  static readonly METADATA: ListenerMetadata = {
    id: SOURCE,
    logical_component: 'health',
    description: 'Asks the person to confirm a change of appointment status and saves it.',
    arguments: [
      {
        listen: [EVENT],
        valued: true,
        parameter: 'id',
        description: 'Global id of the appointment whose status is changed.',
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
    const status = this.payload?.status;
    if (!id) throw new Error('The appointment status request carries no entity id.');
    if (!status) throw new Error('The appointment status request carries no status.');
    if (status !== 'confirmed' && status !== 'completed' && status !== 'canceled' && status !== 'no_show') {
      throw new Error(`The appointment status request has an unknown status: ${status}.`);
    }

    const datasets = EntityRepository.getInstance().all();
    const { dataset, item } = locate(datasets, id);
    if (!dataset.entityTypes.includes(APPOINTMENT_ENTITY_TYPE)) throw new Error(`The entity ${id} is not an appointment.`);
    const current = requiredAppointmentStatus(item);
    if (!(ALLOWED[current] ?? []).includes(status)) {
      throw new Error(`The appointment ${titleOf(item)} cannot go from ${current} to ${status}.`);
    }

    const answer = await confirmActionDialog({
      title: translate('health.confirm.appointment.title', { name: titleOf(item) }),
      confirmLabel: translate(`health.action.${status === 'no_show' ? 'noShow' : status === 'confirmed' ? 'confirm' : status === 'completed' ? 'complete' : 'cancel'}` as MessageKey),
      message: translate('health.confirm.appointment.message', { status: translate(`health.appointment.${status}` as MessageKey) }),
    });
    if (!answer) return;

    const done = showBusy(translate('health.busy.saving'));
    try {
      await updateEntity(item.id, { status }, SOURCE);
      await refreshEntities(SOURCE);
    } catch (error) {
      eventBus.publish('presentation.exception.listener.raised', SOURCE, { message: failureMessage(error) });
    } finally {
      done();
    }
  }
}
