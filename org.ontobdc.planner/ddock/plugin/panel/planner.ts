import { NEW_ICON } from '@/ontobdc/shared/adapter/menu-icons';
import { APPOINTMENT_ENTITY_TYPE, AVAILABILITY_COMMAND, CONTEXT_ENTITY_TYPE, CONTEXT_TREE_COMMAND, DAY_COMPONENT, DAY_ID_PREFIX } from '@/addon/org.ontobdc.planner/ddock/adapter/planner-format';
import type { FreeDay } from '@/addon/org.ontobdc.planner/ddock/adapter/planner-availability-format';
import { monthElement } from '@/ontobdc/shared/adapter/history-calendar';
import { renderTreeView } from '@/ontobdc/shared/adapter/tree-view';
import { onOpenGesture } from '@/ontobdc/shared/adapter/viewport';
import { withEntitiesRead } from '@/ontobdc/shared/adapter/entity-groups';
import { listSkeleton, watchCommand } from '@/ontobdc/shared/adapter/command-pending';
import { CONTAINER_ENTITY_COMMAND } from '@/ontobdc/shared/domain/model/container-command';
import { ContainerRepository } from '@/ontobdc/shared/adapter/container-repository';
import { createMoreMenu } from '@/ontobdc/shared/adapter/more-menu';
import { eventBus } from '@/ontobdc/shared/adapter/event-bus';
import type { Mountable } from '@/ontobdc/shared/adapter/view';
import type { EntityGroup, EntityItem, EntityTreeNode } from '@/ontobdc/shared/domain/model/entity';
import type { DayEntry } from '@/ontobdc/shared/domain/model/history';
import { applyTranslations, getLocale, onLocaleChange, translate, type MessageKey } from '@/ontobdc/shared/plugin/i18n';
import { refreshAction } from '@/ontobdc/shared/adapter/refresh-action';

const SOURCE = 'planner';

type Group = {
  id: string;
  label: MessageKey;
  /** What the group says while it has nothing to list. */
  empty: MessageKey;
  /** The entity type the group creates; a group with none is worked out from the others, so it has no menu to create. */
  entityType?: string;
};

/** The groups of the panel, in the order they are shown. */
const GROUPS: readonly Group[] = [
  { id: 'schedule', label: 'planner.group.schedule', empty: 'planner.schedule.empty', entityType: APPOINTMENT_ENTITY_TYPE },
  { id: 'contexts', label: 'planner.group.contexts', empty: 'planner.contexts.empty', entityType: CONTEXT_ENTITY_TYPE },
  { id: 'availability', label: 'planner.group.availability', empty: 'planner.availability.empty' },
];

const titleOf = (item: EntityItem): string => item.name || item.id;
const valueOf = (item: EntityItem, name: string): string => item.fields.find((field) => field.name === name)?.values[0]?.trim() ?? '';

/** A time of day, in minutes from midnight, as the person reads it; the end of the day, which no clock shows as such, is `24:00`. */
const END_OF_DAY = 24 * 60;
const clock = (minutes: number): string => minutes === END_OF_DAY ? '24:00' : new Intl.DateTimeFormat(getLocale(), { hour: '2-digit', minute: '2-digit' }).format(new Date(2000, 0, 1, Math.floor(minutes / 60), minutes % 60));

/**
 * The Planner panel. Its groups are the schedule, the contexts and the availability, each an
 * accordion section; only one is open at a time. The schedule lists the appointments of the container by
 * when they start, from the entities its datasets hold (`presentation.container.entities.found`). The contexts are a tree: each
 * context, as `presentation.planner.tree.found` gives it. The availability is
 * worked out by a capability of the addon, which the listener of the Planner running asks for whenever the panel becomes the one shown: the free time of the next days. A double click on an item
 * publishes `presentation.database.item.opened`, and the ⋯ of the schedule and of the contexts creates an appointment and a
 * context, through the generic flow of the database (`presentation.entity.new.requested`); the availability has none.
 * The panel starts disabled and is enabled when a container opens. It only shows and reports; what those events mean is up to the listeners.
 */
export default function makePlanner(): Mountable {
  const root = document.createElement('div');
  root.className = 'panel-content tree-panel planner-panel';

  let activated = false;
  const setInactive = (inactive: boolean): void => {
    root.classList.toggle('inactive', inactive);
    root.setAttribute('aria-disabled', inactive ? 'true' : 'false');
    root.inert = inactive;
  };
  const activate = (): void => {
    if (activated) return;
    activated = true;
    setInactive(false);
    render();
  };
  setInactive(true);

  /** Whether the container has answered: until then there is nothing to list, and the panel waits. */
  let loaded = false;
  let datasets: EntityGroup[] = [];
  let openGroup: string = GROUPS[0].id;
  /** The tree of each type that is one, by entity type, as the last `presentation.planner.tree.found` gave it. */
  const trees = new Map<string, EntityTreeNode[]>();
  /** The branches that are open and the place selected, kept across renders: the tree is drawn again whenever its data or the locale change. */
  const expanded = new Set<string>();
  let selectedPlace: string | null = null;
  let selected: HTMLLIElement | null = null;
  /** The free time the capability answered, null until it has; and why it could not, when it could not. */
  let availability: FreeDay[] | null = null;
  let availabilityError: string | null = null;
  /** The day of the availability whose stretches are shown (`YYYY-MM-DD`). */
  let selectedDay: string | null = null;
  const pending = { datasets: false, tree: false, availability: false };
  const moreMenu = createMoreMenu();

  const writable = (): boolean => ContainerRepository.getInstance().get()?.access === 'readwrite';
  /** The entities of a type, from the datasets of the container that declare it. */
  const itemsOf = (entityType: string): EntityItem[] => datasets.filter((dataset) => dataset.entityTypes.includes(entityType)).flatMap((dataset) => dataset.items);
  const datasetOf = (entityType: string): EntityGroup | undefined => datasets.find((dataset) => dataset.entityTypes.includes(entityType));

  /** A moment as the person reads it, in their language; a text that is not a date and time is shown as it is. */
  const moment = (text: string): string => {
    const date = new Date(text);
    return Number.isNaN(date.getTime()) ? text : new Intl.DateTimeFormat(getLocale(), { dateStyle: 'short', timeStyle: 'short' }).format(date);
  };

  const appointmentRow = (dataset: string, item: EntityItem): HTMLLIElement => {
    const li = document.createElement('li');
    li.className = 'tree-node file';
    li.dataset.id = item.id;
    li.setAttribute('role', 'treeitem');
    const row = document.createElement('div');
    row.className = 'tree-row';
    row.style.setProperty('--depth', '0');
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'tree-item';
    const when = `${moment(valueOf(item, 'starts_at'))} – ${moment(valueOf(item, 'ends_at'))}`;
    button.textContent = `${titleOf(item)} · ${when}`;
    button.title = button.textContent;
    button.addEventListener('click', () => {
      selected?.classList.remove('selected');
      selected = li;
      li.classList.add('selected');
    });
    onOpenGesture(button, () => eventBus.publish('presentation.database.item.opened', SOURCE, { group: dataset, id: item.id }));
    row.append(button);
    li.append(row);
    return li;
  };

  /** The appointments, the first to start first. */
  const scheduleBody = (): HTMLElement | null => {
    const dataset = datasetOf(APPOINTMENT_ENTITY_TYPE);
    const items = [...itemsOf(APPOINTMENT_ENTITY_TYPE)].sort((a, b) => valueOf(a, 'starts_at').localeCompare(valueOf(b, 'starts_at')));
    if (!dataset || items.length === 0) return null;
    const list = document.createElement('ul');
    list.className = 'tree planner-list';
    list.setAttribute('role', 'tree');
    list.append(...items.map((item) => appointmentRow(dataset.id, item)));
    return list;
  };

  /** The contexts. */
  const contextsBody = (): HTMLElement | null => {
    const tree = trees.get(CONTEXT_ENTITY_TYPE);
    if (!tree || tree.length === 0) return null;
    return renderTreeView(tree, {
      expanded,
      selected: selectedPlace,
      locale: getLocale(),
      onSelect: (place) => { selectedPlace = place; },
      onToggle: (place, open) => { if (open) expanded.add(place); else expanded.delete(place); },
      onOpen: (node) => eventBus.publish('presentation.database.item.opened', SOURCE, { group: node.dataset, id: node.id }),
    });
  };

  /**
   * The free time of the next days, as the capability worked it out, drawn as the history is: the calendars of the months, the days
   * that have free time highlighted and the ones to click, and below them the stretches of the day picked, each with the context the
   * person is in during it.
   */
  const availabilityBody = (): HTMLElement | null => {
    if (availabilityError) throw new Error(availabilityError);
    if (!availability || availability.length === 0) return null;
    if (!availability.some((day) => day.date === selectedDay)) selectedDay = availability[0].date;
    const picked: string = selectedDay ?? availability[0].date;
    const free = new Map<string, DayEntry>(availability.map((day) => [day.date, { id: day.date, date: day.date }]));

    const now = new Date();
    const keys = new Set<number>([now.getFullYear() * 12 + now.getMonth()]);
    for (const day of availability) keys.add(Number(day.date.slice(0, 4)) * 12 + Number(day.date.slice(5, 7)) - 1);
    const calendars = document.createElement('div');
    calendars.className = 'history-calendars';
    calendars.append(...[...keys].sort((a, b) => a - b).map((key) => monthElement(
      { year: Math.floor(key / 12), month: (key % 12) + 1 },
      free,
      getLocale(),
      (day) => {
        selectedDay = day.date;
        render();
        // The day opens in a tab of its own, with its stretches drawn on a timeline.
        const [year, month, date] = day.date.split('-').map(Number);
        const title = new Intl.DateTimeFormat(getLocale(), { weekday: 'short', day: 'numeric', month: 'short' }).format(new Date(year, month - 1, date));
        eventBus.publish('presentation.main.panel.open.requested', SOURCE, { container: 'surface', id: `${DAY_ID_PREFIX}${day.date}`, component: DAY_COMPONENT, title });
      },
    )));
    [...calendars.querySelectorAll<HTMLElement>(`.history-month[data-month="${picked.slice(0, 7)}"] .history-day.saved`)]
      .find((button) => button.textContent === String(Number(picked.slice(8, 10))))
      ?.classList.add('selected');

    const day = availability.find((candidate) => candidate.date === picked);
    if (!day) throw new Error(`The day ${picked} has no free time.`);
    const [year, month, date] = day.date.split('-').map(Number);
    const written = new Intl.DateTimeFormat(getLocale(), { weekday: 'long', day: 'numeric', month: 'long' }).format(new Date(year, month - 1, date));
    const heading = document.createElement('p');
    heading.className = 'planner-day';
    heading.textContent = written.charAt(0).toLocaleUpperCase(getLocale()) + written.slice(1);
    // The stretches are rows of the same kind as the rows of the other groups, which are not buttons: there is nothing to open in them.
    const list = document.createElement('ul');
    list.className = 'tree planner-list';
    list.setAttribute('role', 'list');
    for (const slot of day.slots) {
      const context = itemsOf(CONTEXT_ENTITY_TYPE).find((item) => item.id === slot.contextId);
      const place = context ? valueOf(context, 'location') : '';
      const row = document.createElement('div');
      row.className = 'tree-row';
      row.style.setProperty('--depth', '0');
      const entry = document.createElement('div');
      entry.className = 'tree-item planner-slot';
      entry.textContent = `${clock(slot.start)} – ${clock(slot.end)} · ${slot.context}${place ? ` (${place})` : ''}`;
      entry.title = entry.textContent;
      row.append(entry);
      const item = document.createElement('li');
      item.className = 'tree-node file';
      item.append(row);
      list.append(item);
    }

    const wrapper = document.createElement('div');
    wrapper.className = 'planner-availability';
    wrapper.append(calendars, heading, list);
    return wrapper;
  };

  const bodies: Readonly<Record<string, () => HTMLElement | null>> = { schedule: scheduleBody, contexts: contextsBody, availability: availabilityBody };

  const render = (): void => {
    moreMenu.close();
    selected = null;
    if (!activated) {
      const empty = document.createElement('p');
      empty.className = 'tree-empty';
      empty.dataset.i18n = 'planner.empty';
      empty.textContent = translate('planner.empty');
      root.replaceChildren(empty);
      applyTranslations(root);
      return;
    }
    if (!loaded) {
      root.replaceChildren(listSkeleton(6));
      return;
    }
    const sections = GROUPS.map((group) => {
      const name = translate(group.label);
      const section = document.createElement('details');
      section.open = group.id === openGroup;
      section.dataset.group = group.id;
      section.dataset.loading = String(pending.datasets || (group.id === 'contexts' && pending.tree) || (group.id === 'availability' && pending.availability));

      const summary = document.createElement('summary');
      const label = document.createElement('span');
      label.className = 'tree-group-label';
      label.textContent = name;
      summary.appendChild(label);

      // The menu of the group: New, an entity of the type the group lists, by the generic flow of the database, and Refresh.
      const entityType = group.entityType;
      const more = document.createElement('button');
      more.type = 'button';
      more.className = 'tree-group-more planner-group-more';
      more.dataset.group = group.id;
      more.setAttribute('aria-label', translate('planner.group.actions', { group: name }));
      more.addEventListener('click', (event) => {
        event.preventDefault();
        event.stopPropagation();
        if (moreMenu.isOpen()) { moreMenu.close(); return; }
        // A group that lists no type of its own has nothing to make.
        const create = entityType ? [{
          id: 'new',
          label: translate('database.menu.new'),
          icon: NEW_ICON,
          disabledReason: writable() ? undefined : translate('container.readOnly'),
          run: () => eventBus.publish('presentation.entity.new.requested', SOURCE, { entityType }),
        }] : [];
        moreMenu.show(more, [...create, refreshAction(SOURCE)]);
      });
      summary.appendChild(more);
      summary.addEventListener('click', (event) => {
        event.preventDefault();
        if (section.open) return;
        for (const sibling of root.querySelectorAll<HTMLDetailsElement>(':scope > details')) sibling.open = false;
        section.open = true;
        openGroup = group.id;
      });
      section.appendChild(summary);

      const body = document.createElement('div');
      body.className = 'tree-group-body planner-group-body';
      // A group that cannot be worked out says why, where its list would be: an entity of the container that lacks what the group needs.
      let content: HTMLElement | null;
      try {
        content = bodies[group.id]();
      } catch (error) {
        const failure = document.createElement('p');
        failure.className = 'tree-empty planner-error';
        failure.setAttribute('role', 'alert');
        failure.textContent = error instanceof Error ? error.message : String(error);
        content = failure;
      }
      if (content) {
        body.appendChild(content);
      } else if (pending.datasets || (group.id === 'contexts' && pending.tree) || (group.id === 'availability' && pending.availability)) {
        body.appendChild(listSkeleton(3));
      } else {
        const empty = document.createElement('p');
        empty.className = 'tree-empty';
        empty.textContent = translate(group.empty);
        body.appendChild(empty);
      }
      section.appendChild(body);
      return section;
    });
    root.replaceChildren(...sections);
    applyTranslations(root);
  };
  render();

  const unsubscribers = [
    watchCommand((command) => command === CONTAINER_ENTITY_COMMAND, (value) => { pending.datasets = value; render(); }),
    watchCommand((command) => command === CONTEXT_TREE_COMMAND, (value) => { pending.tree = value; render(); }),
    watchCommand((command) => command === AVAILABILITY_COMMAND, (value) => { pending.availability = value; render(); }),
    eventBus.subscribe('presentation.container.local.opened', activate),
    eventBus.subscribe('presentation.container.remote.opened', activate),
    eventBus.subscribe('presentation.container.state.reported', ({ payload }) => {
      if (payload?.container) activate();
    }),
    eventBus.subscribe('presentation.container.entities.found', ({ payload }) => {
      datasets = Array.isArray(payload?.groups) ? payload.groups : [];
      loaded = true;
      render();
    }),
    // One entity was read again: it takes the place of the one its dataset had.
    eventBus.subscribe('presentation.container.entity.found', ({ payload }) => {
      datasets = withEntitiesRead(datasets, Array.isArray(payload?.groups) ? payload.groups : []);
      render();
    }),
    eventBus.subscribe('presentation.planner.tree.found', ({ payload }) => {
      if (!payload || !Array.isArray(payload.nodes)) return;
      trees.set(payload.entity, payload.nodes);
      render();
    }),
    eventBus.subscribe('presentation.planner.availability.found', ({ payload }) => {
      if (!payload) return;
      availability = payload.days;
      availabilityError = null;
      render();
    }),
    eventBus.subscribe('presentation.planner.availability.failed', ({ payload }) => {
      availabilityError = payload?.message ?? 'The free time could not be worked out.';
      render();
    }),
    onLocaleChange(render),
  ];

  // A container may already be open by the time the panel mounts; ask for the
  // current state so the panel does not stay locked forever.
  eventBus.publish('presentation.container.state.requested', SOURCE);

  return {
    element: root,
    dispose: () => {
      unsubscribers.forEach((unsubscribe) => unsubscribe());
      moreMenu.close();
      root.remove();
    },
  };
}
