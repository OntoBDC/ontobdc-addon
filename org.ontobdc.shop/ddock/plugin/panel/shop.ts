import { NEW_ICON } from '@/ontobdc/shared/adapter/menu-icons';
import { PURCHASE_ENTITY_TYPE, QUOTATION_ENTITY_TYPE, WISH_ENTITY_TYPE } from '@/addon/org.ontobdc.shop/ddock/adapter/shop-format';
import { withEntitiesRead } from '@/ontobdc/shared/adapter/entity-groups';
import { renderTreeView } from '@/ontobdc/shared/adapter/tree-view';
import { listSkeleton, watchCommand } from '@/ontobdc/shared/adapter/command-pending';
import { CONTAINER_ENTITY_COMMAND } from '@/ontobdc/shared/domain/model/container-command';
import { eventBus } from '@/ontobdc/shared/adapter/event-bus';
import { createMoreMenu } from '@/ontobdc/shared/adapter/more-menu';
import { ContainerRepository } from '@/ontobdc/shared/adapter/container-repository';
import type { Mountable } from '@/ontobdc/shared/adapter/view';
import type { EntityGroup, EntityItem, EntityTreeNode } from '@/ontobdc/shared/domain/model/entity';
import { applyTranslations, getLocale, onLocaleChange, translate, type MessageKey } from '@/ontobdc/shared/plugin/i18n';
import { refreshAction } from '@/ontobdc/shared/adapter/refresh-action';

const SOURCE = 'shop';

type Group = {
  id: string;
  label: MessageKey;
  /** The entity type the dataset that holds the group declares. */
  entityType: string;
  /** What opens below each entity of the group: the entities it is related to, by what they are. */
  branches: (item: EntityItem) => Branch[];
};

/** One kind of entity that is below an entity: what it is called and the global ids of the ones there are. */
type Branch = { label: MessageKey; ids: string[] };

const titleOf = (item: EntityItem): string => item.name || item.id;

/** The fields that hold the global id of the entity an entity came from. */
const WISH_FIELD = 'wish';
const QUOTATION_FIELD = 'quotation';

/** The global ids a field of an entity holds. */
const idsOf = (item: EntityItem, field: string): string[] =>
  (item.fields.find((candidate) => candidate.name === field)?.values[0] ?? '').split('|').map((id) => id.trim()).filter(Boolean);

/**
 * The Shop panel. Its groups are what was quoted, what was bought and what is wished, each an accordion section; only one is
 * open at a time. What a group lists is the entities of the dataset of the container that holds its entity type, as
 * `presentation.container.entities.found` gives the datasets, each a branch that opens with a click into the entities it is
 * related to: a wish into its quotations, a quotation into its wish and its purchases, a purchase into its quotation. The sort
 * orders by title; a double click on an item publishes `presentation.database.item.opened`; and the ⋯ of a group creates an
 * item, through the generic flow of the database (`presentation.entity.new.requested`, for the type of the group: the dataset
 * is made when the container has none). The panel starts disabled and is enabled when a container opens. It only shows and
 * reports; what those events mean is up to the listeners.
 */
export default function makeShop(): Mountable {
  const root = document.createElement('div');
  root.className = 'panel-content tree-panel shop-panel';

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

  /** Whether the container has answered: until then there is nothing to group, and the panel says so. */
  let loaded = false;
  let datasets: EntityGroup[] = [];
  let openGroup = 'quoted';
  const sortOrder = new Map<string, 'asc' | 'desc'>();
  /** Whether the datasets of the container are being read. */
  let pending = false;
  const moreMenu = createMoreMenu();
  /** The groups that are open and the place selected in their trees, kept across renders: the tree is drawn again whenever its data or the locale change. */
  const expanded = new Set<string>();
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

  /** The entity with the global id, and the dataset that keeps it, among the datasets of the container. */
  const locate = (id: string): { dataset: EntityGroup; item: EntityItem } | undefined => {
    for (const dataset of datasets) {
      const item = dataset.items.find((candidate) => candidate.id === id);
      if (item) return { dataset, item };
    }
    return undefined;
  };

  /** The global ids of the entities of a type whose field holds the entity: the relation read from the other side. */
  const holding = (entityType: string, field: string, id: string): string[] =>
    datasets.filter((dataset) => dataset.entityTypes.includes(entityType))
      .flatMap((dataset) => dataset.items)
      .filter((item) => idsOf(item, field).includes(id))
      .map((item) => item.id);

  /** The groups of the panel, in the order they are shown. */
  const groups: readonly Group[] = [
    {
      id: 'quoted', label: 'shop.group.quoted', entityType: QUOTATION_ENTITY_TYPE,
      branches: (item) => [
        { label: 'shop.branch.wishes', ids: idsOf(item, WISH_FIELD) },
        { label: 'shop.branch.purchases', ids: holding(PURCHASE_ENTITY_TYPE, QUOTATION_FIELD, item.id) },
      ],
    },
    {
      id: 'bought', label: 'shop.group.bought', entityType: PURCHASE_ENTITY_TYPE,
      branches: (item) => [{ label: 'shop.branch.quotations', ids: idsOf(item, QUOTATION_FIELD) }],
    },
    {
      id: 'wished', label: 'shop.group.wished', entityType: WISH_ENTITY_TYPE,
      branches: (item) => [{ label: 'shop.branch.quotations', ids: holding(QUOTATION_ENTITY_TYPE, WISH_FIELD, item.id) }],
    },
  ];

  /** One entity below another: shown by its title; one that is not in the container is shown by its id and is not opened. */
  const leafNode = (id: string): EntityTreeNode => {
    const found = locate(id);
    return { iri: null, id, name: found ? titleOf(found.item) : id, type: found?.item.type ?? '', dataset: found?.dataset.id ?? '', children: [] };
  };

  /**
   * The entities of the group, each with the entities it is related to below it, by what they are
   * (`Conversations (2)`, `People (3)`): a kind with none is not shown, and the name of a kind is not opened.
   */
  const relatedNodes = (group: Group): EntityTreeNode[] => shownItems(group).map((item) => ({
    iri: null,
    id: item.id,
    name: titleOf(item),
    type: item.type,
    dataset: datasetOf(group)?.id ?? '',
    children: group.branches(item).filter((branch) => branch.ids.length > 0).map((branch): EntityTreeNode => ({
      iri: null,
      id: `${item.id}\u0000${branch.label}`,
      name: `${translate(branch.label)} (${branch.ids.length})`,
      type: 'branch',
      dataset: '',
      children: branch.ids.map(leafNode),
    })),
  }));

  const render = (): void => {
    moreMenu.close();
    if (!loaded && pending) {
      root.replaceChildren(listSkeleton(6));
      return;
    }
    if (!loaded) {
      const empty = document.createElement('p');
      empty.className = 'tree-empty';
      empty.dataset.i18n = 'shop.empty';
      empty.textContent = translate('shop.empty');
      root.replaceChildren(empty);
      return;
    }
    const sections = groups.map((group) => {
      const dataset = datasetOf(group);
      const shown = shownItems(group);
      const name = translate(group.label);

      const section = document.createElement('details');
      section.open = group.id === openGroup;
      section.dataset.group = group.id;
      section.dataset.loading = String(pending);

      const summary = document.createElement('summary');
      const label = document.createElement('span');
      label.className = 'tree-group-label';
      label.textContent = `${name} (${shown.length})`;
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

      // The menu of the group: New, an entity of the dataset that holds them, by the generic flow of the database.
      const more = document.createElement('button');
      more.type = 'button';
      more.className = 'tree-group-more shop-group-more';
      more.dataset.group = group.id;
      more.setAttribute('aria-label', translate('shop.group.actions', { group: name }));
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
      body.className = 'tree-group-body shop-group-body';
      if (dataset && shown.length > 0) {
        // The entities of the group, each opening into the ones it is related to.
        body.appendChild(renderTreeView(relatedNodes(group), {
          expanded,
          selected: selectedPlace,
          order: sortOrder.get(group.id),
          locale: getLocale(),
          onSelect: (place) => { selectedPlace = place; },
          onToggle: (place, open) => { if (open) expanded.add(place); else expanded.delete(place); },
          onOpen: (node) => { if (node.dataset) eventBus.publish('presentation.database.item.opened', SOURCE, { group: node.dataset, id: node.id }); },
        }));
      }
      if (pending && body.childElementCount === 0) body.appendChild(listSkeleton(3));
      section.appendChild(body);
      return section;
    });
    root.replaceChildren(...sections);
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
