/** A stretch of a day, in minutes from midnight, in the context the person is in during it. */
export type FreeSlot = { start: number; end: number; contextId: string; context: string; /** How the time of the context is available: `on_site` or `remote`. */ availability: string };
/** The free time of one day: `date` is `YYYY-MM-DD`. */
export type FreeDay = { date: string; slots: FreeSlot[] };

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);

/**
 * The days that `ontobdc run --capability …free_time_calculated` answers, or null when the response is not that answer.
 * A day or a stretch that lacks what it needs is not skipped: the answer is not the one the capability gives.
 */
export function freeDaysOf(response: unknown): FreeDay[] | null {
  const result = isRecord(response) && isRecord(response.content) && isRecord(response.content.result) ? response.content.result : undefined;
  const days = result?.days;
  if (!Array.isArray(days)) return null;
  const parsed: FreeDay[] = [];
  for (const day of days) {
    if (!isRecord(day) || typeof day.date !== 'string' || !Array.isArray(day.slots)) return null;
    const slots: FreeSlot[] = [];
    for (const slot of day.slots) {
      if (!isRecord(slot) || typeof slot.start !== 'number' || typeof slot.end !== 'number' || typeof slot.context_id !== 'string' || typeof slot.context !== 'string' || typeof slot.availability !== 'string') return null;
      slots.push({ start: slot.start, end: slot.end, contextId: slot.context_id, context: slot.context, availability: slot.availability });
    }
    parsed.push({ date: day.date, slots });
  }
  return parsed;
}
