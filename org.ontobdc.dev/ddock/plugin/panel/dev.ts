import { APPLICATION_ENTITY_TYPE } from '@/addon/org.ontobdc.dev/ddock/adapter/dev-format';
import { listSkeleton, watchCommand } from '@/ontobdc/shared/adapter/command-pending';
import { ContainerRepository } from '@/ontobdc/shared/adapter/container-repository';
import { withEntitiesRead } from '@/ontobdc/shared/adapter/entity-groups';
import { eventBus } from '@/ontobdc/shared/adapter/event-bus';
import { NEW_ICON } from '@/ontobdc/shared/adapter/menu-icons';
import { createMoreMenu } from '@/ontobdc/shared/adapter/more-menu';
import { refreshAction } from '@/ontobdc/shared/adapter/refresh-action';
import { renderTreeView } from '@/ontobdc/shared/adapter/tree-view';
import type { Mountable } from '@/ontobdc/shared/adapter/view';
import { CONTAINER_ENTITY_COMMAND } from '@/ontobdc/shared/domain/model/container-command';
import type { EntityGroup, EntityItem, EntityTreeNode } from '@/ontobdc/shared/domain/model/entity';
import { applyTranslations, getLocale, onLocaleChange, translate, type MessageKey } from '@/ontobdc/shared/plugin/i18n';

const SOURCE = 'dev';

type Group = {
  id: string;
  label: MessageKey;
  /** The entity type the dataset that holds the group declares. */
  entityType: string;
};

/** The groups of the panel, in the order they are shown. */
const GROUPS: readonly Group[] = [{ id: 'applications', label: 'dev.group.applications', entityType: APPLICATION_ENTITY_TYPE }];

const titleOf = (item: EntityItem): string => item.name || item.id;

/**
 * The Dev panel: its groups, each an accordion section; only one is open at a time. What a group lists is the entities of the
 * dataset of the container that holds its entity type. The sort orders by title; a double click on an item publishes
 * `presentation.database.item.opened`; and the ⋯ of a group creates an item, through the generic flow of the database
 * (`presentation.entity.new.requested`: the dataset is made when the container has none), or refreshes the container.
 * The panel starts disabled and is enabled when a container opens.
 */
export default function makeDev(): Mountable {
  const root = document.createElement('div');
  root.className = 'panel-content tree-panel dev-panel';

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
  };
  setInactive(true);

  /** Whether the container has answered: until then there is nothing to count. */
  let loaded = false;
  let datasets: EntityGroup[] = [];
  let openGroup = 'applications';
  const sortOrder = new Map<string, 'asc' | 'desc'>();
  /** Whether the datasets of the container are being read. */
  let pending = false;
  const moreMenu = createMoreMenu();
  let selectedPlace: string | null = null;

  const writable = (): boolean => ContainerRepository.getInstance().get()?.access === 'readwrite';
  const datasetOf = (group: Group): EntityGroup | undefined => datasets.find((dataset) => dataset.entityTypes.includes(group.entityType));

  /** The items the group shows, sorted when asked. */
  const shownItems = (group: Group): EntityItem[] => {
    const items = datasetOf(group)?.items ?? [];
    const order = sortOrder.get(group.id);
    if (!order) return items;
    const sign = order === 'asc' ? 1 : -1;
    return [...items].sort((a, b) => sign * titleOf(a).localeCompare(titleOf(b), getLocale(), { numeric: true, sensitivity: 'base' }));
  };

  const nodes = (group: Group): EntityTreeNode[] => shownItems(group).map((item) => ({
    iri: null,
    id: item.id,
    name: titleOf(item),
    type: item.type,
    dataset: datasetOf(group)?.id ?? '',
    children: [],
  }));

  const render = (): void => {
    moreMenu.close();
    root.replaceChildren(...GROUPS.map((group) => {
      const name = translate(group.label);
      const shown = shownItems(group);
      const section = document.createElement('details');
      section.open = group.id === openGroup;
      section.dataset.group = group.id;
      section.dataset.loading = String(pending);

      const summary = document.createElement('summary');
      const label = document.createElement('span');
      label.className = 'tree-group-label';
      label.textContent = loaded ? `${name} (${shown.length})` : name;
      summary.appendChild(label);
      // Sorts the group's items by title: A to Z, then Z to A, and so on.
      const order = sortOrder.get(group.id);
      const sort = document.createElement('button');
      sort.type = 'button';
      sort.className = 'group-sort';
      sort.dataset.order = order ?? 'none';
      sort.textContent = order === 'asc' ? 'A→Z' : order === 'desc' ? 'Z→A' : 'A↕Z';
      sort.title = translate(order === 'asc' ? 'group.sort.desc' : 'group.sort.asc');
      sort.setAttribute('aria-label', sort.title);
      sort.addEventListener('click', (event) => {
        event.preventDefault();
        event.stopPropagation();
        sortOrder.set(group.id, order === 'asc' ? 'desc' : 'asc');
        render();
      });
      summary.appendChild(sort);

      const more = document.createElement('button');
      more.type = 'button';
      more.className = 'tree-group-more';
      more.dataset.group = group.id;
      more.setAttribute('aria-label', translate('dev.group.actions', { group: name }));
      more.addEventListener('click', (event) => {
        event.preventDefault();
        event.stopPropagation();
        if (moreMenu.isOpen()) { moreMenu.close(); return; }
        moreMenu.show(more, [
          {
            id: 'new',
            label: translate('database.menu.new'),
            icon: NEW_ICON,
            disabledReason: writable() ? undefined : translate('container.readOnly'),
            run: () => eventBus.publish('presentation.entity.new.requested', SOURCE, { entityType: group.entityType }),
          },
          refreshAction(SOURCE),
        ]);
      });
      summary.appendChild(more);
      section.appendChild(summary);

      summary.addEventListener('click', (event) => {
        event.preventDefault();
        if (section.open) return;
        for (const sibling of root.querySelectorAll<HTMLDetailsElement>(':scope > details')) sibling.open = false;
        section.open = true;
        openGroup = group.id;
      });

      const body = document.createElement('div');
      body.className = 'tree-group-body';
      if (shown.length > 0) {
        body.appendChild(renderTreeView(nodes(group), {
          expanded: new Set<string>(),
          selected: selectedPlace,
          order: sortOrder.get(group.id),
          locale: getLocale(),
          onSelect: (place) => { selectedPlace = place; },
          onToggle: () => undefined,
          onOpen: (node) => { if (node.dataset) eventBus.publish('presentation.database.item.opened', SOURCE, { group: node.dataset, id: node.id }); },
        }));
      }
      if (pending && body.childElementCount === 0) body.appendChild(listSkeleton(3));
      section.appendChild(body);
      return section;
    }));
    applyTranslations(root);
  };
  render();

  const unsubscribers = [
    watchCommand((command) => command === CONTAINER_ENTITY_COMMAND, (value) => { pending = value; render(); }),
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
