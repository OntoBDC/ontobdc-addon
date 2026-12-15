import { answeredAvailability } from '@/addon/org.ontobdc.planner/ddock/adapter/planner-availability-requests';
import { setFreeDays } from '@/addon/org.ontobdc.planner/ddock/adapter/planner-availability-store';
import { freeDaysOf } from '@/addon/org.ontobdc.planner/ddock/adapter/planner-availability-format';
import { eventBus, type AppEvent } from '@/ontobdc/shared/adapter/event-bus';
import type { AppEventMap } from '@/ontobdc/shared/domain/model/event';
import type { ListenerMetadata } from '@/ontobdc/shared/domain/model/listener';

const SUCCESS = 'presentation.main.code.success';
const FAILURE = 'presentation.main.code.failure';
const SOURCE = 'planner_on_availability_answered';

export class OnAvailabilityAnsweredPlanner {
  static readonly METADATA: ListenerMetadata = {
    id: SOURCE,
    logical_component: 'planner',
    description: 'Fills the availability of the Planner panel with what the capability of the free time answered, or says why it did not.',
    arguments: [
      {
        listen: [SUCCESS, FAILURE],
        valued: false,
        description: 'A command ran and worked, or failed; the request says whether it was the one of the free time.',
        type: 'str',
      },
    ],
  };

  private readonly event: AppEvent;

  constructor(event: AppEvent) {
    this.event = event;
  }

  /** Publishes the free time the command answered, or the reason it did not. */
  run(): void {
    const payload = this.event.payload as AppEventMap[typeof SUCCESS] | AppEventMap[typeof FAILURE] | undefined;
    if (!payload || !answeredAvailability(payload.requestId, SOURCE)) return;

    if (this.event.type === FAILURE) {
      eventBus.publish('presentation.planner.availability.failed', SOURCE, { message: (payload as AppEventMap[typeof FAILURE]).message });
      return;
    }
    const days = freeDaysOf((payload as AppEventMap[typeof SUCCESS]).result.stdout);
    if (days) setFreeDays(days);
    if (days) eventBus.publish('presentation.planner.availability.found', SOURCE, { days });
    else eventBus.publish('presentation.planner.availability.failed', SOURCE, { message: 'The free time command did not answer with days.' });
  }
}
