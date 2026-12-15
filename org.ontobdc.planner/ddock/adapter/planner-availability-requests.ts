import { AVAILABILITY_COMMAND } from '@/addon/org.ontobdc.planner/ddock/adapter/planner-format';
import { eventBus } from '@/ontobdc/shared/adapter/event-bus';

/** The ids of the requests of the free time that are still waiting for an answer: the answer of a command that is not one of them is not for the Planner. */
const pending = new Set<string>();
/** Whether the Planner is the view of the left pane that is shown: the free time is worked out only while it is. */
let shown = false;
/** Whether something changed while a request was waiting: the answer to come is already out of date. */
let stale = false;

export const setPlannerShown = (value: boolean): void => { shown = value; };
export const plannerShown = (): boolean => shown;

/**
 * Asks for the free time. One request waits at a time: an identical one would replace it in the queue, which then ends as a failure;
 * a change that comes while one waits makes the answer old, so the free time is asked for again once it has come.
 */
export function requestAvailability(source: string): void {
  if (pending.size > 0) {
    stale = true;
    return;
  }
  const requestId = crypto.randomUUID();
  pending.add(requestId);
  eventBus.publish('presentation.main.command.requested', source, { requestId, command: AVAILABILITY_COMMAND });
}

/** Takes the request out when the command that ended is one of the free time; true when it was. Asks again if something changed meanwhile. */
export function answeredAvailability(requestId: string, source: string): boolean {
  if (!pending.delete(requestId)) return false;
  if (stale && shown) {
    stale = false;
    requestAvailability(source);
  }
  stale = false;
  return true;
}
