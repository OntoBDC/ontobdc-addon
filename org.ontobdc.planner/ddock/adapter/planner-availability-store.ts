import type { FreeDay } from '@/addon/org.ontobdc.planner/ddock/adapter/planner-availability-format';

/** The free time the capability answered last, kept for a tab that opens after the answer came. Null until it has answered. */
let known: FreeDay[] | null = null;

export const setFreeDays = (days: FreeDay[]): void => { known = days; };
export const freeDays = (): FreeDay[] | null => known;
