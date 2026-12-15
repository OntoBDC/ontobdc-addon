import { CONTEXT_TREE_COMMAND } from '@/addon/org.ontobdc.planner/ddock/adapter/planner-format';
import { plannerShown, requestAvailability } from '@/addon/org.ontobdc.planner/ddock/adapter/planner-availability-requests';
import { eventBus } from '@/ontobdc/shared/adapter/event-bus';
import type { ListenerMetadata } from '@/ontobdc/shared/domain/model/listener';

const SOURCE = 'planner_on_container_refresh_completed';

export class OnContainerRefreshCompletedPlanner {
  static readonly METADATA: ListenerMetadata = {
    id: SOURCE,
    logical_component: 'planner',
    description: 'Asks for the tree of contexts of the container once it was refreshed, and again whenever an entity changed; and for the free time, when the Planner is shown.',
    arguments: [
      {
        listen: [
          'presentation.container.refresh.completed',
          'presentation.entity.created',
          'presentation.entity.saved',
          'presentation.entity.deleted',
        ],
        valued: false,
        description: 'The container was refreshed, or an entity was created, saved or deleted.',
        type: 'str',
      },
    ],
  };

  /** Requests the listing; the terminal shows it and the run listener executes it. The free time is worked out again too while the Planner is shown, since what the contexts and the appointments say may have changed. */
  run(): void {
    if (plannerShown()) requestAvailability(SOURCE);
    eventBus.publish('presentation.main.command.requested', SOURCE, {
      requestId: crypto.randomUUID(),
      command: CONTEXT_TREE_COMMAND,
    });
  }
}
