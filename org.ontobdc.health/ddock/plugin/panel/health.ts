import { NEW_ICON } from '@/ontobdc/shared/adapter/menu-icons';
import {
  APPOINTMENT_ENTITY_TYPE,
  CLINICAL_ENCOUNTER_ENTITY_TYPE,
  CLINICAL_EXAM_ENTITY_TYPE,
  EXAM_STATUSES,
  PATIENT_ENTITY_TYPE,
  PRACTITIONER_ENTITY_TYPE,
  PRESCRIPTION_ENTITY_TYPE,
  PRESCRIPTION_STATUSES,
} from '@/addon/org.ontobdc.health/ddock/adapter/health-format';
import { clinicSummary } from '@/addon/org.ontobdc.health/ddock/adapter/health-calc';
import { problemsOf } from '@/addon/org.ontobdc.health/ddock/adapter/health-problems';
import {
  allergiesOf,
  appointmentsOf,
  datasetOf,
  dateOfDateTime,
  encountersOf,
  examsOf,
  formatDate,
  formatDateTime,
  named,
  optionalBloodType,
  optionalValue,
  patientsOf,
  practitionersOf,
  prescriptionsOf,
  requiredAppointmentKind,
  requiredAppointmentStatus,
  requiredDate,
  requiredDateTime,
  requiredExamKind,
  requiredExamStatus,
  requiredId,
  requiredPractitionerStatus,
  requiredPrescriptionStatus,
  requiredValue,
  titleOf,
  todayAsDate,
} from '@/addon/org.ontobdc.health/ddock/adapter/health-read';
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

const SOURCE = 'health';

type Group = {
  id: string;
  label: MessageKey;
  entityType: string;
};

const GROUPS: readonly Group[] = [
  { id: 'patients', label: 'health.group.patients', entityType: PATIENT_ENTITY_TYPE },
  { id: 'appointments', label: 'health.group.appointments', entityType: APPOINTMENT_ENTITY_TYPE },
  { id: 'encounters', label: 'health.group.encounters', entityType: CLINICAL_ENCOUNTER_ENTITY_TYPE },
  { id: 'exams', label: 'health.group.exams', entityType: CLINICAL_EXAM_ENTITY_TYPE },
  { id: 'prescriptions', label: 'health.group.prescriptions', entityType: PRESCRIPTION_ENTITY_TYPE },
  { id: 'practitioners', label: 'health.group.practitioners', entityType: PRACTITIONER_ENTITY_TYPE },
];

type ItemAction = { label: MessageKey; run: () => void };

/**
 * The Health panel. Its groups are the patients, the appointments, the clinical records, the exams and
 * reports, the prescriptions and the practitioners, each an accordion section; only one is open at a time.
 * The panel starts with a clinic summary. Patients open into their appointments, records, exams and
 * prescriptions. Appointments are grouped by today, upcoming and past. Records are grouped by patient.
 * Exams and prescriptions are grouped by status. A double click on an item publishes
 * `presentation.database.item.opened`. The ⋯ of a group creates an entity through the generic flow.
 * Confirm, complete, cancel, report and deliver are asked of the listeners. The panel starts disabled
 * and is enabled when a container opens.
 */
export default function makeHealth(): Mountable {
  const root = document.createElement('div');
  root.className = 'panel-content tree-panel health-panel';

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
  let openGroup = 'patients';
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

  const itemsOfGroup = (group: Group): EntityItem[] => {
    if (group.id === 'patients') return patientsOf(datasets);
    if (group.id === 'appointments') return appointmentsOf(datasets);
    if (group.id === 'encounters') return encountersOf(datasets);
    if (group.id === 'exams') return examsOf(datasets);
    if (group.id === 'prescriptions') return prescriptionsOf(datasets);
    return practitionersOf(datasets);
  };

  const holding = (items: EntityItem[], field: string, id: string): EntityItem[] =>
    items.filter((item) => optionalValue(item, field) === id);

  const leafNode = (id: string): EntityTreeNode => {
    for (const dataset of datasets) {
      const item = dataset.items.find((candidate) => candidate.id === id);
      if (item) {
        return { iri: null, id, name: titleOf(item), type: item.type, dataset: dataset.id, children: [] };
      }
    }
    return { iri: null, id, name: id, type: '', dataset: '', children: [] };
  };

  const branch = (id: string, name: string, children: EntityTreeNode[]): EntityTreeNode => ({
    iri: null,
    id,
    name: `${name} (${children.length})`,
    type: 'branch',
    dataset: '',
    children,
  });

  const itemLabel = (group: Group, item: EntityItem): string => {
    const problem = problems.get(item.id);
    if (problem) return `⚠ ${titleOf(item)} — ${problem}`;
    const locale = getLocale();
    if (group.id === 'patients') {
      const blood = optionalBloodType(item);
      const allergies = allergiesOf(item);
      const parts = [titleOf(item)];
      if (blood) parts.push(translate(`health.blood.${blood}` as MessageKey));
      if (allergies) parts.push(`⚠ ${translate('health.allergy')}: ${allergies}`);
      return parts.join(' — ');
    }
    if (group.id === 'appointments') {
      return `${titleOf(item)} — ${formatDateTime(requiredDateTime(item, 'scheduled_at'), locale)} — ${named(datasets, requiredId(item, 'patient'))} — ${translate(`health.kind.${requiredAppointmentKind(item)}` as MessageKey)} — ${translate(`health.appointment.${requiredAppointmentStatus(item)}` as MessageKey)}`;
    }
    if (group.id === 'encounters') {
      const assessment = optionalValue(item, 'assessment');
      const icd = optionalValue(item, 'icd_code');
      const extra = [assessment, icd].filter(Boolean).join(' · ');
      return `${titleOf(item)} — ${formatDate(requiredDate(item, 'encounter_date'), locale)} — ${named(datasets, requiredId(item, 'patient'))}${extra ? ` — ${extra}` : ''}`;
    }
    if (group.id === 'exams') {
      return `${titleOf(item)} — ${translate(`health.examKind.${requiredExamKind(item)}` as MessageKey)} — ${named(datasets, requiredId(item, 'patient'))} — ${translate(`health.exam.${requiredExamStatus(item)}` as MessageKey)}`;
    }
    if (group.id === 'prescriptions') {
      return `${titleOf(item)} — ${requiredValue(item, 'medication')} — ${named(datasets, requiredId(item, 'patient'))} — ${translate(`health.prescription.${requiredPrescriptionStatus(item)}` as MessageKey)}`;
    }
    const specialty = optionalValue(item, 'specialty');
    const license = optionalValue(item, 'professional_license');
    return `${titleOf(item)}${specialty ? ` — ${specialty}` : ''}${license ? ` — ${license}` : ''} — ${translate(`health.practitioner.${requiredPractitionerStatus(item)}` as MessageKey)}`;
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

  const relatedBranch = (item: EntityItem, label: MessageKey, related: EntityItem[]): EntityTreeNode | null => {
    if (related.length === 0) return null;
    return branch(`${item.id}\u0000${label}`, translate(label), related.map((candidate) => leafNode(candidate.id)));
  };

  const patientNodes = (group: Group): EntityTreeNode[] =>
    sorted(patientsOf(datasets), group.id).map((item) => {
      const node = leaf(group, item);
      node.children = [
        relatedBranch(item, 'health.branch.appointments', holding(appointmentsOf(datasets), 'patient', item.id)),
        relatedBranch(item, 'health.branch.encounters', holding(encountersOf(datasets), 'patient', item.id)),
        relatedBranch(item, 'health.branch.exams', holding(examsOf(datasets), 'patient', item.id)),
        relatedBranch(item, 'health.branch.prescriptions', holding(prescriptionsOf(datasets), 'patient', item.id)),
      ].filter((child): child is EntityTreeNode => child !== null);
      return node;
    });

  const appointmentNodes = (group: Group): EntityTreeNode[] => {
    const today = todayAsDate();
    const items = appointmentsOf(datasets);
    const dateOf = (item: EntityItem): string => dateOfDateTime(requiredDateTime(item, 'scheduled_at'));
    const ofDay = (predicate: (date: string) => boolean): EntityItem[] =>
      items.filter((item) => !problems.has(item.id) && predicate(dateOf(item)));
    const broken = items.filter((item) => problems.has(item.id));
    return [
      branch(`${group.id}\u0000today`, translate('health.bucket.today'), sorted(ofDay((date) => date === today), group.id).map((item) => leaf(group, item))),
      branch(`${group.id}\u0000upcoming`, translate('health.bucket.upcoming'), sorted(ofDay((date) => date > today), group.id).map((item) => leaf(group, item))),
      branch(`${group.id}\u0000past`, translate('health.bucket.past'), sorted(ofDay((date) => date < today), group.id).map((item) => leaf(group, item))),
      ...(broken.length > 0 ? [branch(`${group.id}\u0000broken`, `⚠ ${translate('health.summary.problems', { count: String(broken.length) })}`, broken.map((item) => leaf(group, item)))] : []),
    ];
  };

  const encounterNodes = (group: Group): EntityTreeNode[] => {
    const patients = patientsOf(datasets);
    const known = new Set(patients.map((patient) => patient.id));
    const items = encountersOf(datasets);
    const lost = items.filter((item) => optionalValue(item, 'patient') && !known.has(optionalValue(item, 'patient')));
    return [
      ...patients.map((patient) => branch(
        `${group.id}\u0000${patient.id}`,
        titleOf(patient),
        sorted(holding(items, 'patient', patient.id), group.id).map((item) => leaf(group, item)),
      )),
      ...(lost.length > 0 ? [branch(`${group.id}\u0000lost`, `⚠ ${translate('health.bucket.lostPatient')}`, lost.map((item) => leaf(group, item)))] : []),
    ];
  };

  const examNodes = (group: Group): EntityTreeNode[] =>
    EXAM_STATUSES.map((status) => branch(
      `${group.id}\u0000${status}`,
      translate(`health.exam.${status}` as MessageKey),
      sorted(examsOf(datasets).filter((item) => !problems.has(item.id) && requiredExamStatus(item) === status), group.id).map((item) => leaf(group, item)),
    )).concat(
      examsOf(datasets).some((item) => problems.has(item.id))
        ? [branch(`${group.id}\u0000broken`, `⚠ ${translate('health.summary.problems', { count: String(examsOf(datasets).filter((item) => problems.has(item.id)).length) })}`, examsOf(datasets).filter((item) => problems.has(item.id)).map((item) => leaf(group, item)))]
        : [],
    );

  const prescriptionNodes = (group: Group): EntityTreeNode[] =>
    PRESCRIPTION_STATUSES.map((status) => branch(
      `${group.id}\u0000${status}`,
      translate(`health.prescription.${status}` as MessageKey),
      sorted(prescriptionsOf(datasets).filter((item) => !problems.has(item.id) && requiredPrescriptionStatus(item) === status), group.id).map((item) => leaf(group, item)),
    )).concat(
      prescriptionsOf(datasets).some((item) => problems.has(item.id))
        ? [branch(`${group.id}\u0000broken`, `⚠ ${translate('health.summary.problems', { count: String(prescriptionsOf(datasets).filter((item) => problems.has(item.id)).length) })}`, prescriptionsOf(datasets).filter((item) => problems.has(item.id)).map((item) => leaf(group, item)))]
        : [],
    );

  const practitionerNodes = (group: Group): EntityTreeNode[] =>
    sorted(practitionersOf(datasets), group.id).map((item) => {
      const node = leaf(group, item);
      const related = relatedBranch(item, 'health.branch.appointments', holding(appointmentsOf(datasets), 'practitioner', item.id));
      node.children = related ? [related] : [];
      return node;
    });

  const nodesOf = (group: Group): EntityTreeNode[] => {
    if (group.id === 'patients') return patientNodes(group);
    if (group.id === 'appointments') return appointmentNodes(group);
    if (group.id === 'encounters') return encounterNodes(group);
    if (group.id === 'exams') return examNodes(group);
    if (group.id === 'prescriptions') return prescriptionNodes(group);
    return practitionerNodes(group);
  };

  const actionsOf = (group: Group, item: EntityItem): ItemAction[] => {
    if (!writable() || problems.has(item.id)) return [];
    if (group.id === 'appointments') {
      const status = requiredAppointmentStatus(item);
      const actions: ItemAction[] = [];
      if (status === 'scheduled') {
        actions.push({ label: 'health.action.confirm', run: () => eventBus.publish('presentation.health.appointment.status.requested', SOURCE, { id: item.id, status: 'confirmed' }) });
      }
      if (status === 'scheduled' || status === 'confirmed') {
        actions.push({ label: 'health.action.complete', run: () => eventBus.publish('presentation.health.appointment.status.requested', SOURCE, { id: item.id, status: 'completed' }) });
        actions.push({ label: 'health.action.cancel', run: () => eventBus.publish('presentation.health.appointment.status.requested', SOURCE, { id: item.id, status: 'canceled' }) });
        actions.push({ label: 'health.action.noShow', run: () => eventBus.publish('presentation.health.appointment.status.requested', SOURCE, { id: item.id, status: 'no_show' }) });
      }
      if ((status === 'confirmed' || status === 'completed') && !encountersOf(datasets).some((encounter) => optionalValue(encounter, 'appointment') === item.id)) {
        actions.push({ label: 'health.action.openRecord', run: () => eventBus.publish('presentation.health.encounter.from.appointment.requested', SOURCE, { id: item.id }) });
      }
      return actions;
    }
    if (group.id === 'exams') {
      const status = requiredExamStatus(item);
      if (status === 'requested') {
        return [
          { label: 'health.action.schedule', run: () => eventBus.publish('presentation.health.exam.status.requested', SOURCE, { id: item.id, status: 'scheduled' }) },
          { label: 'health.action.perform', run: () => eventBus.publish('presentation.health.exam.status.requested', SOURCE, { id: item.id, status: 'performed' }) },
          { label: 'health.action.cancel', run: () => eventBus.publish('presentation.health.exam.status.requested', SOURCE, { id: item.id, status: 'canceled' }) },
        ];
      }
      if (status === 'scheduled') {
        return [
          { label: 'health.action.perform', run: () => eventBus.publish('presentation.health.exam.status.requested', SOURCE, { id: item.id, status: 'performed' }) },
          { label: 'health.action.cancel', run: () => eventBus.publish('presentation.health.exam.status.requested', SOURCE, { id: item.id, status: 'canceled' }) },
        ];
      }
      if (status === 'performed') {
        return [{ label: 'health.action.report', run: () => eventBus.publish('presentation.health.exam.status.requested', SOURCE, { id: item.id, status: 'reported' }) }];
      }
      if (status === 'reported') {
        return [{ label: 'health.action.deliver', run: () => eventBus.publish('presentation.health.exam.status.requested', SOURCE, { id: item.id, status: 'delivered' }) }];
      }
      return [];
    }
    if (group.id === 'prescriptions') {
      if (requiredPrescriptionStatus(item) !== 'active') return [];
      return [
        { label: 'health.action.complete', run: () => eventBus.publish('presentation.health.prescription.status.requested', SOURCE, { id: item.id, status: 'completed' }) },
        { label: 'health.action.cancel', run: () => eventBus.publish('presentation.health.prescription.status.requested', SOURCE, { id: item.id, status: 'canceled' }) },
      ];
    }
    return [];
  };

  const attachActions = (body: HTMLElement, group: Group): void => {
    if (group.id !== 'appointments' && group.id !== 'exams' && group.id !== 'prescriptions') return;
    for (const item of itemsOfGroup(group)) {
      const actions = actionsOf(group, item);
      if (actions.length === 0) continue;
      const node = [...body.querySelectorAll<HTMLElement>('.tree-node')].find((candidate) => candidate.dataset.id === item.id);
      const row = node?.querySelector<HTMLElement>(':scope > .tree-row');
      if (!row) throw new Error(`The Health panel has no row for ${item.id}.`);
      const wrap = document.createElement('span');
      wrap.className = 'health-item-actions';
      for (const action of actions) {
        const button = document.createElement('button');
        button.type = 'button';
        button.className = 'health-item-action';
        button.textContent = translate(action.label);
        button.addEventListener('click', (event) => {
          event.preventDefault();
          event.stopPropagation();
          action.run();
        });
        wrap.append(button);
      }
      row.append(wrap);
    }
  };

  const summaryElement = (): HTMLElement => {
    const box = document.createElement('div');
    box.className = 'health-summary';
    const heading = document.createElement('h2');
    heading.textContent = translate('health.summary.title');
    box.append(heading);

    if (problems.size > 0) {
      const warning = document.createElement('div');
      warning.className = 'health-error';
      warning.textContent = translate('health.summary.problems', { count: String(problems.size) });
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

    const summary = clinicSummary(datasets);
    const lines: Array<[MessageKey, string]> = [
      ['health.summary.patients', String(summary.patients)],
      ['health.summary.today', String(summary.appointmentsToday)],
      ['health.summary.open', String(summary.openAppointments)],
      ['health.summary.encounters', String(summary.encounters)],
      ['health.summary.exams', String(summary.examsAwaitingReport)],
      ['health.summary.prescriptions', String(summary.activePrescriptions)],
      ['health.summary.practitioners', String(summary.activePractitioners)],
    ];
    for (const [key, value] of lines) {
      const line = document.createElement('div');
      line.className = 'health-summary-row';
      const label = document.createElement('span');
      label.textContent = translate(key);
      const amount = document.createElement('span');
      amount.textContent = value;
      line.append(label, amount);
      box.append(line);
    }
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
      empty.dataset.i18n = 'health.empty';
      empty.textContent = translate('health.empty');
      root.replaceChildren(empty);
      return;
    }
    try {
      problems = problemsOf(datasets);
      const sections = GROUPS.map((group) => {
        const nodes = nodesOf(group);
        const count = itemsOfGroup(group).length;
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
        more.className = 'tree-group-more health-group-more';
        more.dataset.group = group.id;
        more.setAttribute('aria-label', translate('health.group.actions', { group: name }));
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
        body.className = 'tree-group-body health-group-body';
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
      failure.className = 'health-error';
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
