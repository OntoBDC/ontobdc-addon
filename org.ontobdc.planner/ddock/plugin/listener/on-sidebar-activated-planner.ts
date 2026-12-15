import { PLANNER_VIEW } from '@/addon/org.ontobdc.planner/ddock/adapter/planner-format';
import { requestAvailability, setPlannerShown } from '@/addon/org.ontobdc.planner/ddock/adapter/planner-availability-requests';
import type { AppEvent } from '@/ontobdc/shared/adapter/event-bus';
import type { AppEventMap } from '@/ontobdc/shared/domain/model/event';
import type { ListenerMetadata } from '@/ontobdc/shared/domain/model/listener';

const EVENT = 'presentation.sidebar.view.activated';
const SOURCE = 'planner_on_sidebar_activated';
type Payload = AppEventMap[typeof EVENT];

export class OnSidebarActivatedPlanner {
  static readonly METADATA: ListenerMetadata = {
    id: SOURCE,
    logical_component: 'planner',
    description: 'Asks for the free time whenever the Planner becomes the view shown in the left pane.',
    arguments: [
      {
        listen: [EVENT],
        valued: false,
        description: 'A view of the left pane became the one shown.',
        type: 'str',
      },
    ],
  };

  private readonly payload: Payload | undefined;

  constructor(event: AppEvent) {
    this.payload = event.payload as Payload | undefined;
  }

  /** Remembers whether the Planner is the view shown, and asks for the free time when it became it. */
  run(): void {
    const shown = this.payload?.view === PLANNER_VIEW;
    setPlannerShown(shown);
    if (shown) requestAvailability(SOURCE);
  }
}
