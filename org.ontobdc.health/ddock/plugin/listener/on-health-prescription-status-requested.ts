import { confirmActionDialog } from '@/addon/org.ontobdc.health/ddock/adapter/health-dialog';
import { PRESCRIPTION_ENTITY_TYPE } from '@/addon/org.ontobdc.health/ddock/adapter/health-format';
import { locate, requiredPrescriptionStatus, titleOf } from '@/addon/org.ontobdc.health/ddock/adapter/health-read';
import { refreshEntities, updateEntity } from '@/addon/org.ontobdc.health/ddock/adapter/health-write';
import { showBusy } from '@/ontobdc/shared/adapter/busy';
import { failureMessage } from '@/ontobdc/shared/adapter/command-request';
import { EntityRepository } from '@/ontobdc/shared/adapter/entity-repository';
import { eventBus, type AppEvent } from '@/ontobdc/shared/adapter/event-bus';
import type { AppEventMap } from '@/ontobdc/shared/domain/model/event';
import type { ListenerMetadata } from '@/ontobdc/shared/domain/model/listener';
import { translate, type MessageKey } from '@/ontobdc/shared/plugin/i18n';

const EVENT = 'presentation.health.prescription.status.requested';
const SOURCE = 'health_on_prescription_status_requested';
type Payload = AppEventMap[typeof EVENT];

export class OnHealthPrescriptionStatusRequested {
  static readonly METADATA: ListenerMetadata = {
    id: SOURCE,
    logical_component: 'health',
    description: 'Asks the person to confirm completing or canceling a prescription and saves the status.',
    arguments: [
      {
        listen: [EVENT],
        valued: true,
        parameter: 'id',
        description: 'Global id of the prescription whose status is changed.',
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
    if (!id) throw new Error('The prescription status request carries no entity id.');
    if (!status) throw new Error('The prescription status request carries no status.');
    if (status !== 'completed' && status !== 'canceled') {
      throw new Error(`The prescription status request has an unknown status: ${status}.`);
    }

    const datasets = EntityRepository.getInstance().all();
    const { dataset, item } = locate(datasets, id);
    if (!dataset.entityTypes.includes(PRESCRIPTION_ENTITY_TYPE)) throw new Error(`The entity ${id} is not a prescription.`);
    const current = requiredPrescriptionStatus(item);
    if (current !== 'active') {
      throw new Error(`The prescription ${titleOf(item)} is ${current} and cannot go to ${status}.`);
    }

    const answer = await confirmActionDialog({
      title: translate('health.confirm.prescription.title', { name: titleOf(item) }),
      confirmLabel: translate((status === 'completed' ? 'health.action.complete' : 'health.action.cancel') as MessageKey),
      message: translate('health.confirm.prescription.message', { status: translate(`health.prescription.${status}` as MessageKey) }),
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
