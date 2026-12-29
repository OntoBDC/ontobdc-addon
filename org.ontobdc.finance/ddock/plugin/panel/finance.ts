import { NEW_ICON } from '@/ontobdc/shared/adapter/menu-icons';
import {
  ACCOUNT_ENTITY_TYPE,
  COST_CENTER_ENTITY_TYPE,
  FIXED_BILL_ENTITY_TYPE,
  PAYABLE_ENTITY_TYPE,
  RECEIVABLE_ENTITY_TYPE,
  TRANSACTION_ENTITY_TYPE,
} from '@/addon/org.ontobdc.finance/ddock/adapter/finance-format';
import {
  accountBalance,
  costCenterBuckets,
  itemsInBucket,
  money,
  summariesByCostCenter,
  summariesByCurrency,
} from '@/addon/org.ontobdc.finance/ddock/adapter/finance-calc';
import {
  accountsOf,
  costCentersOf,
  datasetOf,
  fixedBillsOf,
  optionalValue,
  payablesOf,
  receivablesOf,
  requiredDirection,
  requiredAmount,
  requiredCurrency,
  requiredDate,
  requiredStatus,
  titleOf,
  todayAsDate,
  transactionsOf,
} from '@/addon/org.ontobdc.finance/ddock/adapter/finance-read';
import { problemsOf } from '@/addon/org.ontobdc.finance/ddock/adapter/finance-problems';
import { dueDateOf, isOverdue, openMonths } from '@/addon/org.ontobdc.finance/ddock/adapter/finance-due';
import { paidOf, paymentsOf, remainingOf, reversedIds } from '@/addon/org.ontobdc.finance/ddock/adapter/finance-ledger';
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

const SOURCE = 'finance';

type Group = {
  id: string;
  label: MessageKey;
  entityType: string;
  grouped: boolean;
};

const GROUPS: readonly Group[] = [
  { id: 'accounts', label: 'finance.group.accounts', entityType: ACCOUNT_ENTITY_TYPE, grouped: false },
  { id: 'fixed', label: 'finance.group.fixed', entityType: FIXED_BILL_ENTITY_TYPE, grouped: true },
  { id: 'variable', label: 'finance.group.variable', entityType: PAYABLE_ENTITY_TYPE, grouped: true },
  { id: 'receivables', label: 'finance.group.receivables', entityType: RECEIVABLE_ENTITY_TYPE, grouped: true },
  { id: 'history', label: 'finance.group.history', entityType: TRANSACTION_ENTITY_TYPE, grouped: true },
  { id: 'cost_centers', label: 'finance.group.costCenters', entityType: COST_CENTER_ENTITY_TYPE, grouped: false },
];

/**
 * The Finance panel. Its groups are the accounts, the fixed bills, the variable bills, the expected
 * receivables, the history and the cost centers, each an accordion section; only one is open at a time.
 * Accounts list each account with its current balance. Fixed bills, variable bills, receivables and
 * history are grouped by cost center, always with a Default bucket. A double click on an item publishes
 * `presentation.database.item.opened`. The ⋯ of a group creates an entity through the generic flow, and
 * Variable also creates an installment purchase. Report payment and Report receipt are asked of the
 * listeners. The panel starts disabled and is enabled when a container opens.
 */
export default function makeFinance(): Mountable {
  const root = document.createElement('div');
  root.className = 'panel-content tree-panel finance-panel';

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

  let loaded = false;
  let datasets: EntityGroup[] = [];
  let problems = new Map<string, string>();
  let openGroup = 'accounts';
  const sortOrder = new Map<string, 'asc' | 'desc'>();
  let pending = false;
  const moreMenu = createMoreMenu();
  const expanded = new Set<string>();
  let selectedPlace: string | null = null;

  const writable = (): boolean => ContainerRepository.getInstance().get()?.access === 'readwrite';

  const sorted = (items: EntityItem[], groupId: string): EntityItem[] => {
    const order = sortOrder.get(groupId);
    if (!order) return items;
    const sign = order === 'asc' ? 1 : -1;
    return [...items].sort((a, b) => sign * titleOf(a).localeCompare(titleOf(b), getLocale(), { numeric: true, sensitivity: 'base' }));
  };

  const accountLabel = (item: EntityItem): string => {
    const currency = requiredCurrency(item);
    // A balance that takes a transaction with something wrong is not told.
    if (transactionsOf(datasets).some((transaction) => problems.has(transaction.id) && optionalValue(transaction, 'account') === item.id)) {
      return `⚠ ${titleOf(item)} — ${translate('finance.error.balance')}`;
    }
    return `${titleOf(item)} (${money(accountBalance(item, transactionsOf(datasets)), currency, getLocale())})`;
  };

  const itemLabel = (group: Group, item: EntityItem): string => {
    const problem = problems.get(item.id);
    if (problem) return `⚠ ${titleOf(item)} — ${problem}`;
    if (group.id === 'accounts') return accountLabel(item);
    if (group.id === 'cost_centers') return titleOf(item);
    const amount = money(requiredAmount(item), requiredCurrency(item), getLocale());
    /** What the partial payments of an open entry already paid, and what is left. */
    const partly = (month: string | null): string => {
      const paid = paidOf(item, paymentsOf(item, transactionsOf(datasets), month));
      if (paid === 0) return '';
      const written = (value: number): string => money(value, requiredCurrency(item), getLocale());
      return ` — ${translate('finance.partly', { paid: written(paid), remaining: written(remainingOf(item, transactionsOf(datasets), month)) })}`;
    };
    const today = todayAsDate();
    const day = (date: string): string => new Date(`${date}T00:00:00Z`).toLocaleDateString(getLocale(), { timeZone: 'UTC' });
    if (group.id === 'fixed') {
      if (requiredStatus(item) === 'canceled') return `${titleOf(item)} — ${amount} — ${translate('finance.status.canceled')}`;
      const open = openMonths(item, transactionsOf(datasets), today);
      if (open.length === 0) return `${titleOf(item)} — ${amount} — ${translate('finance.status.paid')}`;
      // The oldest month not paid is the one to pay next.
      const due = dueDateOf(item, open[0]);
      const state = translate(due < today ? 'finance.status.overdue' : 'finance.status.pending');
      const more = open.length > 1 ? ` (${translate('finance.status.openMonths', { count: String(open.length) })})` : '';
      return `${titleOf(item)} — ${amount} — ${translate('finance.due', { date: day(due) })} — ${state}${more}${partly(open[0])}`;
    }
    if (group.id === 'variable' || group.id === 'receivables') {
      const stored = requiredStatus(item);
      const status = stored === 'pending' && isOverdue(item, today) ? 'overdue' : stored;
      const number = optionalValue(item, 'installment_number');
      const total = optionalValue(item, 'installment_total');
      // The title of an installment made here already says which one it is.
      const installment = number && total && !titleOf(item).endsWith(`${number}/${total}`) ? ` ${number}/${total}` : '';
      return `${titleOf(item)}${installment} — ${amount} — ${translate('finance.due', { date: day(requiredDate(item, 'due_date')) })} — ${translate(`finance.status.${status}` as MessageKey)}${status === 'settled' || status === 'canceled' ? '' : partly(null)}`;
    }
    const direction = requiredDirection(item);
    const mark = optionalValue(item, 'reverses') ? ` — ${translate('finance.history.reversal')}`
      : reversedIds(transactionsOf(datasets)).has(item.id) ? ` — ${translate('finance.history.reversed')}` : '';
    return `${titleOf(item)} — ${translate(`finance.direction.${direction}` as MessageKey)} — ${amount}${mark}`;
  };

  const leaf = (group: Group, item: EntityItem): EntityTreeNode => {
    const dataset = datasetOf(datasets, group.entityType);
    if (!dataset) throw new Error(`The container has no dataset that holds ${group.entityType}.`);
    return {
      iri: null,
      id: item.id,
      name: itemLabel(group, item),
      type: item.type,
      dataset: dataset.id,
      children: [],
    };
  };

  const groupedNodes = (group: Group): EntityTreeNode[] => {
    const items = group.id === 'fixed' ? fixedBillsOf(datasets)
      : group.id === 'variable' ? payablesOf(datasets)
        : group.id === 'receivables' ? receivablesOf(datasets)
          : transactionsOf(datasets);
    // An item whose cost center the container does not have is in no bucket of a cost center: it is told apart, to be opened and corrected.
    const centers = new Set(costCentersOf(datasets).map((center) => center.id));
    const lost = items.filter((item) => optionalValue(item, 'cost_center') && !centers.has(optionalValue(item, 'cost_center')));
    const known = items.filter((item) => !lost.includes(item));
    const branch = (id: string, name: string, children: EntityItem[]): EntityTreeNode => ({
      iri: null,
      id: `${group.id}\u0000${id}`,
      name: `${name} (${children.length})`,
      type: 'branch',
      dataset: '',
      children: sorted(children, group.id).map((item) => leaf(group, item)),
    });
    return [
      ...costCenterBuckets(datasets, translate('finance.costCenter.default'))
        .map((bucket) => branch(bucket.id || 'default', bucket.name, itemsInBucket(known, datasets, bucket.id))),
      ...(lost.length > 0 ? [branch('lost', `⚠ ${translate('finance.costCenter.lost')}`, lost)] : []),
    ];
  };

  const flatNodes = (group: Group): EntityTreeNode[] => {
    const items = group.id === 'accounts' ? accountsOf(datasets) : costCentersOf(datasets);
    return sorted(items, group.id).map((item) => leaf(group, item));
  };

  const actionOf = (group: Group, item: EntityItem): { label: MessageKey; run: () => void } | null => {
    if (!writable() || problems.has(item.id)) return null;
    if (group.id === 'fixed') {
      if (requiredStatus(item) === 'canceled') return null;
      if (openMonths(item, transactionsOf(datasets), todayAsDate()).length === 0) return null;
      return { label: 'finance.payment.confirm', run: () => eventBus.publish('presentation.finance.payment.requested', SOURCE, { kind: 'fixed_bill', id: item.id }) };
    }
    if (group.id === 'variable') {
      const status = requiredStatus(item);
      if (status === 'settled' || status === 'canceled') return null;
      return { label: 'finance.payment.confirm', run: () => eventBus.publish('presentation.finance.payment.requested', SOURCE, { kind: 'payable', id: item.id }) };
    }
    if (group.id === 'receivables') {
      const status = requiredStatus(item);
      if (status === 'settled' || status === 'canceled') return null;
      return { label: 'finance.receipt.confirm', run: () => eventBus.publish('presentation.finance.receipt.requested', SOURCE, { id: item.id }) };
    }
    if (group.id === 'history') {
      if (optionalValue(item, 'reverses') || reversedIds(transactionsOf(datasets)).has(item.id)) return null;
      return { label: 'finance.reversal.confirm', run: () => eventBus.publish('presentation.finance.reversal.requested', SOURCE, { id: item.id }) };
    }
    return null;
  };

  const attachActions = (body: HTMLElement, group: Group): void => {
    if (!group.grouped) return;
    const items = group.id === 'fixed' ? fixedBillsOf(datasets) : group.id === 'variable' ? payablesOf(datasets) : group.id === 'receivables' ? receivablesOf(datasets) : transactionsOf(datasets);
    for (const item of items) {
      const action = actionOf(group, item);
      if (!action) continue;
      const node = [...body.querySelectorAll<HTMLElement>('.tree-node')].find((candidate) => candidate.dataset.id === item.id);
      const row = node?.querySelector<HTMLElement>(':scope > .tree-row');
      if (!row) throw new Error(`The Finance panel has no row for ${item.id}.`);
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'finance-item-action';
      button.textContent = translate(action.label);
      button.addEventListener('click', (event) => {
        event.preventDefault();
        event.stopPropagation();
        action.run();
      });
      row.append(button);
    }
  };

  const summaryElement = (): HTMLElement => {
    const box = document.createElement('div');
    box.className = 'finance-summary';
    const heading = document.createElement('h2');
    heading.textContent = translate('finance.summary.title');
    box.append(heading);

    if (problems.size > 0) {
      const warning = document.createElement('div');
      warning.className = 'finance-error';
      warning.textContent = translate('finance.summary.problems', { count: String(problems.size) });
      const list = document.createElement('ul');
      for (const problem of problems.values()) {
        const line = document.createElement('li');
        line.textContent = problem;
        list.append(line);
      }
      warning.append(list);
      box.append(warning);
      return box;
    }

    const locale = getLocale();
    for (const row of summariesByCurrency(datasets)) {
      const block = document.createElement('div');
      block.className = 'finance-summary-block';
      const title = document.createElement('div');
      title.className = 'finance-summary-title';
      title.textContent = translate('finance.summary.currency', { currency: row.currency });
      block.append(title);
      const lines: Array<[MessageKey, string]> = [
        ['finance.summary.balances', money(row.balances, row.currency, locale)],
        ['finance.summary.receivables', money(row.expectedReceivables, row.currency, locale)],
        ['finance.summary.payables', money(row.expectedPayables, row.currency, locale)],
        ['finance.summary.projected', money(row.projected, row.currency, locale)],
        ['finance.summary.settledIn', money(row.settledIn, row.currency, locale)],
        ['finance.summary.settledOut', money(row.settledOut, row.currency, locale)],
      ];
      for (const [key, value] of lines) {
        const line = document.createElement('div');
        line.className = 'finance-summary-row';
        const label = document.createElement('span');
        label.textContent = translate(key);
        const amount = document.createElement('span');
        amount.textContent = value;
        line.append(label, amount);
        block.append(line);
      }
      box.append(block);
    }

    const centers = document.createElement('div');
    centers.className = 'finance-summary-block';
    const centersTitle = document.createElement('div');
    centersTitle.className = 'finance-summary-title';
    centersTitle.textContent = translate('finance.summary.costCenters');
    centers.append(centersTitle);
    for (const row of summariesByCostCenter(datasets, translate('finance.costCenter.default'))) {
      const line = document.createElement('div');
      line.className = 'finance-summary-row';
      const label = document.createElement('span');
      label.textContent = row.currency ? `${row.name} (${row.currency})` : row.name;
      const amount = document.createElement('span');
      amount.textContent = row.currency
        ? `${translate('finance.summary.receivables')} ${money(row.expectedReceivables, row.currency, locale)} · ${translate('finance.summary.payables')} ${money(row.expectedPayables, row.currency, locale)}`
        : translate('finance.summary.emptyCenter');
      line.append(label, amount);
      centers.append(line);
    }
    box.append(centers);
    return box;
  };

  const render = (): void => {
    moreMenu.close();
    if (!loaded && pending) {
      root.replaceChildren(listSkeleton(6));
      return;
    }
    if (!loaded) {
      const empty = document.createElement('p');
      empty.className = 'tree-empty';
      empty.dataset.i18n = 'finance.empty';
      empty.textContent = translate('finance.empty');
      root.replaceChildren(empty);
      return;
    }
    try {
      problems = problemsOf(datasets);
      const sections = GROUPS.map((group) => {
        const nodes = group.grouped ? groupedNodes(group) : flatNodes(group);
        const count = group.grouped
          ? (group.id === 'fixed' ? fixedBillsOf(datasets) : group.id === 'variable' ? payablesOf(datasets) : group.id === 'receivables' ? receivablesOf(datasets) : transactionsOf(datasets)).length
          : (group.id === 'accounts' ? accountsOf(datasets) : costCentersOf(datasets)).length;
        const name = translate(group.label);

        const section = document.createElement('details');
        section.open = group.id === openGroup;
        section.dataset.group = group.id;
        section.dataset.loading = String(pending);

        const summary = document.createElement('summary');
        const label = document.createElement('span');
        label.className = 'tree-group-label';
        label.textContent = `${name} (${count})`;
        summary.appendChild(label);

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
        more.className = 'tree-group-more finance-group-more';
        more.dataset.group = group.id;
        more.setAttribute('aria-label', translate('finance.group.actions', { group: name }));
        more.addEventListener('click', (event) => {
          event.preventDefault();
          event.stopPropagation();
          if (moreMenu.isOpen()) { moreMenu.close(); return; }
          const blocker = writable() ? undefined : translate('container.readOnly');
          moreMenu.show(more, [
            {
              id: 'new',
              label: translate('database.menu.new'),
              icon: NEW_ICON,
              disabledReason: blocker,
              run: () => eventBus.publish('presentation.entity.new.requested', SOURCE, { entityType: group.entityType }),
            },
            ...(group.id === 'variable' ? [{
              id: 'installment',
              label: translate('finance.installment.menu'),
              icon: NEW_ICON,
              disabledReason: blocker,
              run: () => eventBus.publish('presentation.finance.installment.requested', SOURCE, {}),
            }] : []),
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
        body.className = 'tree-group-body finance-group-body';
        if (nodes.length > 0) {
          body.appendChild(renderTreeView(nodes, {
            expanded,
            selected: selectedPlace,
            order: sortOrder.get(group.id),
            locale: getLocale(),
            onSelect: (place) => { selectedPlace = place; },
            onToggle: (place, open) => { if (open) expanded.add(place); else expanded.delete(place); },
            onOpen: (node) => { if (node.dataset) eventBus.publish('presentation.database.item.opened', SOURCE, { group: node.dataset, id: node.id }); },
          }));
          attachActions(body, group);
        }
        if (pending && body.childElementCount === 0) body.appendChild(listSkeleton(3));
        section.appendChild(body);
        return section;
      });
      root.replaceChildren(summaryElement(), ...sections);
      applyTranslations(root);
    } catch (error) {
      const failure = document.createElement('p');
      failure.className = 'finance-error';
      failure.textContent = error instanceof Error ? error.message : String(error);
      root.replaceChildren(failure);
    }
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
    eventBus.subscribe('presentation.container.entity.found', ({ payload }) => {
      datasets = withEntitiesRead(datasets, Array.isArray(payload?.groups) ? payload.groups : []);
      render();
    }),
    onLocaleChange(render),
  ];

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
