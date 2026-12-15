import type { FreeDay } from '@/addon/org.ontobdc.planner/ddock/adapter/planner-availability-format';
import type { EntityTreeNode } from '@/ontobdc/shared/domain/model/entity';

/**
 * The events of the Planner addon and the data each one carries. The addon adds
 * them to the event map of the application (`AppEventMap`) from here, so the core
 * does not know the addon: it only needs this file to be part of the build.
 */
export type PlannerEvents = {
  /** `ontobdc container --entity <type> --tree` answered: the entities of the type, each with the entities below it; replaces the tree of the type. */
  'presentation.planner.tree.found': { entity: string; nodes: EntityTreeNode[] };
  /** The tree of the type could not be read; the Planner panel keeps what it showed. */
  'presentation.planner.tree.failed': { entity: string; message: string };
  /** `ontobdc run --capability …free_time_calculated` answered: the days that have free time. */
  'presentation.planner.availability.found': { days: FreeDay[] };
  /** The free time could not be worked out; `message` says why. */
  'presentation.planner.availability.failed': { message: string };
};

declare module '@/ontobdc/shared/domain/model/event' {
  // eslint-disable-next-line @typescript-eslint/no-empty-object-type
  interface AppEventMap extends PlannerEvents {}
}
