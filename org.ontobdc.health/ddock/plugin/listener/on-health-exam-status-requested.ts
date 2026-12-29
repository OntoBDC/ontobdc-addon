import { confirmActionDialog, examPerformedDialog, examReportDialog } from '@/addon/org.ontobdc.health/ddock/adapter/health-dialog';
import { CLINICAL_EXAM_ENTITY_TYPE } from '@/addon/org.ontobdc.health/ddock/adapter/health-format';
import { locate, optionalValue, requiredExamStatus, titleOf } from '@/addon/org.ontobdc.health/ddock/adapter/health-read';
import { refreshEntities, updateEntity } from '@/addon/org.ontobdc.health/ddock/adapter/health-write';
import { showBusy } from '@/ontobdc/shared/adapter/busy';
import { failureMessage } from '@/ontobdc/shared/adapter/command-request';
import { EntityRepository } from '@/ontobdc/shared/adapter/entity-repository';
import { eventBus, type AppEvent } from '@/ontobdc/shared/adapter/event-bus';
import type { AppEventMap } from '@/ontobdc/shared/domain/model/event';
import type { ListenerMetadata } from '@/ontobdc/shared/domain/model/listener';
import { translate, type MessageKey } from '@/ontobdc/shared/plugin/i18n';

const EVENT = 'presentation.health.exam.status.requested';
const SOURCE = 'health_on_exam_status_requested';
type Payload = AppEventMap[typeof EVENT];

const ALLOWED: Record<string, readonly string[]> = {
  requested: ['scheduled', 'performed', 'canceled'],
  scheduled: ['performed', 'canceled'],
  performed: ['reported'],
  reported: ['delivered'],
};

const confirmKey = (status: Payload['status']): MessageKey => {
  if (status === 'scheduled') return 'health.action.schedule';
  if (status === 'performed') return 'health.action.perform';
  if (status === 'reported') return 'health.action.report';
  if (status === 'delivered') return 'health.action.deliver';
  return 'health.action.cancel';
};

export class OnHealthExamStatusRequested {
  static readonly METADATA: ListenerMetadata = {
    id: SOURCE,
    logical_component: 'health',
    description: 'Asks the person to confirm a change of exam status, collects the report when needed, and saves it.',
    arguments: [
      {
        listen: [EVENT],
        valued: true,
        parameter: 'id',
        description: 'Global id of the clinical exam whose status is changed.',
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
    if (!id) throw new Error('The exam status request carries no entity id.');
    if (!status) throw new Error('The exam status request carries no status.');
    if (status !== 'scheduled' && status !== 'performed' && status !== 'reported' && status !== 'delivered' && status !== 'canceled') {
      throw new Error(`The exam status request has an unknown status: ${status}.`);
    }

    const datasets = EntityRepository.getInstance().all();
    const { dataset, item } = locate(datasets, id);
    if (!dataset.entityTypes.includes(CLINICAL_EXAM_ENTITY_TYPE)) throw new Error(`The entity ${id} is not a clinical exam.`);
    const current = requiredExamStatus(item);
    if (!(ALLOWED[current] ?? []).includes(status)) {
      throw new Error(`The exam ${titleOf(item)} cannot go from ${current} to ${status}.`);
    }

    const changes: Record<string, string> = { exam_status: status };
    if (status === 'performed') {
      const answer = await examPerformedDialog({
        title: translate('health.perform.title', { name: titleOf(item) }),
        confirmLabel: translate('health.action.perform'),
      });
      if (!answer) return;
      changes.performed_date = answer.performedDate;
    } else if (status === 'reported') {
      const answer = await examReportDialog({
        title: translate('health.report.title', { name: titleOf(item) }),
        confirmLabel: translate('health.action.report'),
        findings: optionalValue(item, 'findings'),
        conclusion: optionalValue(item, 'conclusion'),
      });
      if (!answer) return;
      changes.findings = answer.findings;
      changes.conclusion = answer.conclusion;
    } else {
      const answer = await confirmActionDialog({
        title: translate('health.confirm.exam.title', { name: titleOf(item) }),
        confirmLabel: translate(confirmKey(status)),
        message: translate('health.confirm.exam.message', { status: translate(`health.exam.${status}` as MessageKey) }),
      });
      if (!answer) return;
    }

    const done = showBusy(translate('health.busy.saving'));
    try {
      await updateEntity(item.id, changes, SOURCE);
      await refreshEntities(SOURCE);
    } catch (error) {
      eventBus.publish('presentation.exception.listener.raised', SOURCE, { message: failureMessage(error) });
    } finally {
      done();
    }
  }
}
