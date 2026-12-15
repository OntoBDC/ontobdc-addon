import { DAY_ID_PREFIX } from '@/addon/org.ontobdc.planner/ddock/adapter/planner-format';
import { freeDays } from '@/addon/org.ontobdc.planner/ddock/adapter/planner-availability-store';
import { requestAvailability } from '@/addon/org.ontobdc.planner/ddock/adapter/planner-availability-requests';
import type { FreeDay, FreeSlot } from '@/addon/org.ontobdc.planner/ddock/adapter/planner-availability-format';
import { eventBus } from '@/ontobdc/shared/adapter/event-bus';
import type { Mountable } from '@/ontobdc/shared/adapter/view';
import { applyTranslations, getLocale, onLocaleChange, translate, type MessageKey } from '@/ontobdc/shared/plugin/i18n';

const SOURCE = 'planner_day';
/** How tall an hour is in the timeline, in pixels, and how far each overlapping stretch is moved from the one under it. */
const HOUR_PX = 40;
const LANE_OFFSET_PX = 18;
const MINUTES_PER_HOUR = 60;
const HOURS_PER_DAY = 24;
/** The hues the contexts are told apart by, in the order they first appear in the day. */
const HUES = [205, 150, 35, 280, 350, 175] as const;
const AVAILABILITY_LABELS: Readonly<Record<string, MessageKey>> = { on_site: 'planner.day.on_site', remote: 'planner.day.remote' };

/** The clock of a minute of the day; the end of the day is `24:00`. */
const clock = (minutes: number): string => minutes === HOURS_PER_DAY * MINUTES_PER_HOUR
  ? '24:00'
  : new Intl.DateTimeFormat(getLocale(), { hour: '2-digit', minute: '2-digit' }).format(new Date(2000, 0, 1, Math.floor(minutes / MINUTES_PER_HOUR), minutes % MINUTES_PER_HOUR));

/**
 * The lane of each stretch: the first lane in which the stretch before it has ended, so that the stretches that overlap are in different
 * lanes and the ones that do not share one.
 */
function lanesOf(slots: FreeSlot[]): number[] {
  const ends: number[] = [];
  return slots.map((slot) => {
    const lane = ends.findIndex((end) => end <= slot.start);
    const taken = lane === -1 ? ends.length : lane;
    ends[taken] = slot.end;
    return taken;
  });
}

/**
 * The tab of a day of the availability, whose panel id is `plannerday-<YYYY-MM-DD>`: the day as a timeline from 00:00 to 24:00, with a
 * band for each free stretch, a color for each context. Stretches that overlap are moved a little to the side, one over the other, so that
 * it shows there is more than one; the time already taken (by a blocked context or an appointment) is not part of a stretch, so it is not filled.
 */
export default function makePlannerDay({ id }: { id: string }): Mountable {
  if (!id.startsWith(DAY_ID_PREFIX)) throw new Error(`The panel ${id} is not the tab of a day of the Planner.`);
  const date = id.slice(DAY_ID_PREFIX.length);
  const [year, month, day] = date.split('-').map(Number);
  if (![year, month, day].every(Number.isInteger)) throw new Error(`The panel ${id} has no date.`);

  const root = document.createElement('div');
  root.className = 'panel-content entity-viewer planner-day-viewer';
  root.tabIndex = -1;

  let requested = false;
  const render = (): void => {
    const header = document.createElement('header');
    const chip = document.createElement('span');
    chip.className = 'entity-type';
    chip.textContent = translate('planner.day.kind');
    const title = document.createElement('h2');
    title.className = 'entity-title';
    const written = new Intl.DateTimeFormat(getLocale(), { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }).format(new Date(year, month - 1, day));
    title.textContent = written.charAt(0).toLocaleUpperCase(getLocale()) + written.slice(1);
    header.append(chip, title);

    const known: FreeDay[] | null = freeDays();
    if (known === null) {
      // Opened before the free time was worked out (the tab came back with the layout): it is asked for, and the answer redraws the tab.
      if (!requested) {
        requested = true;
        requestAvailability(SOURCE);
      }
      const waiting = document.createElement('p');
      waiting.className = 'entity-missing';
      waiting.textContent = translate('planner.day.waiting');
      root.replaceChildren(header, waiting);
      return;
    }
    const slots = [...(known.find((candidate) => candidate.date === date)?.slots ?? [])].sort((a, b) => a.start - b.start || a.end - b.end);
    if (slots.length === 0) {
      const empty = document.createElement('p');
      empty.className = 'entity-missing';
      empty.textContent = translate('planner.day.empty');
      root.replaceChildren(header, empty);
      return;
    }

    const hues = new Map<string, number>();
    for (const slot of slots) if (!hues.has(slot.contextId)) hues.set(slot.contextId, HUES[hues.size % HUES.length]);

    const legend = document.createElement('ul');
    legend.className = 'planner-day-legend';
    const described = new Set<string>();
    for (const slot of slots) {
      if (described.has(slot.contextId)) continue;
      described.add(slot.contextId);
      const entry = document.createElement('li');
      const swatch = document.createElement('span');
      swatch.className = 'planner-day-swatch';
      swatch.style.setProperty('--band-hue', String(hues.get(slot.contextId)));
      const label = AVAILABILITY_LABELS[slot.availability];
      if (!label) throw new Error(`A free stretch has an availability that is not on_site or remote: ${slot.availability}.`);
      entry.append(swatch, `${slot.context} · ${translate(label)}`);
      legend.append(entry);
    }

    const timeline = document.createElement('div');
    timeline.className = 'planner-day-timeline';
    timeline.style.height = `${HOURS_PER_DAY * HOUR_PX}px`;
    for (let hour = 0; hour <= HOURS_PER_DAY; hour += 1) {
      const line = document.createElement('div');
      line.className = 'planner-day-hour';
      line.style.top = `${hour * HOUR_PX}px`;
      line.textContent = clock(hour * MINUTES_PER_HOUR);
      timeline.append(line);
    }
    const lanes = lanesOf(slots);
    slots.forEach((slot, index) => {
      const band = document.createElement('div');
      band.className = 'planner-day-band';
      band.style.setProperty('--band-hue', String(hues.get(slot.contextId)));
      band.style.setProperty('--lane', String(lanes[index]));
      band.style.setProperty('--lane-offset', `${LANE_OFFSET_PX}px`);
      band.style.top = `${(slot.start / MINUTES_PER_HOUR) * HOUR_PX}px`;
      band.style.height = `${((slot.end - slot.start) / MINUTES_PER_HOUR) * HOUR_PX}px`;
      band.textContent = `${clock(slot.start)} – ${clock(slot.end)} · ${slot.context}`;
      band.title = band.textContent;
      timeline.append(band);
    });

    root.replaceChildren(header, legend, timeline);
    applyTranslations(root);
    // The timeline starts where the day does: the scroll is put a little before the first stretch.
    queueMicrotask(() => { root.scrollTop = Math.max(0, (slots[0].start / MINUTES_PER_HOUR) * HOUR_PX - HOUR_PX); });
  };
  render();

  const unsubscribers = [
    eventBus.subscribe('presentation.planner.availability.found', render),
    onLocaleChange(render),
  ];

  return {
    element: root,
    dispose: () => {
      unsubscribers.forEach((unsubscribe) => unsubscribe());
      root.remove();
    },
  };
}
