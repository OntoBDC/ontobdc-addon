import { eventBus } from '@/ontobdc/shared/adapter/event-bus';
import type { Mountable } from '@/ontobdc/shared/adapter/view';
import { applyTranslations, onLocaleChange, translate, type MessageKey } from '@/ontobdc/shared/plugin/i18n';

const SOURCE = 'planner';

type Group = {
  id: string;
  label: MessageKey;
  /** What the group says while it has nothing to list. */
  empty: MessageKey;
};

/** The groups of the panel, in the order they are shown. */
const GROUPS: readonly Group[] = [
  { id: 'schedule', label: 'planner.group.schedule', empty: 'planner.schedule.empty' },
  { id: 'contexts', label: 'planner.group.contexts', empty: 'planner.contexts.empty' },
];

/**
 * The Planner panel. Its groups are the schedule and the contexts, each an
 * accordion section; only one is open at a time. The panel starts disabled and
 * is enabled when a container opens. It only shows and reports; the groups have
 * no entities to list yet, so each one says it is empty.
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

  let openGroup: string = GROUPS[0].id;

  const render = (): void => {
    if (!activated) {
      const empty = document.createElement('p');
      empty.className = 'tree-empty';
      empty.dataset.i18n = 'planner.empty';
      empty.textContent = translate('planner.empty');
      root.replaceChildren(empty);
      applyTranslations(root);
      return;
    }
    const sections = GROUPS.map((group) => {
      const section = document.createElement('details');
      section.open = group.id === openGroup;
      section.dataset.group = group.id;

      const summary = document.createElement('summary');
      const label = document.createElement('span');
      label.className = 'tree-group-label';
      label.textContent = translate(group.label);
      summary.appendChild(label);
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
      const empty = document.createElement('p');
      empty.className = 'tree-empty';
      empty.textContent = translate(group.empty);
      body.appendChild(empty);
      section.appendChild(body);
      return section;
    });
    root.replaceChildren(...sections);
    applyTranslations(root);
  };
  render();

  const unsubscribers = [
    eventBus.subscribe('presentation.container.local.opened', activate),
    eventBus.subscribe('presentation.container.remote.opened', activate),
    eventBus.subscribe('presentation.container.state.reported', ({ payload }) => {
      if (payload?.container) activate();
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
      root.remove();
    },
  };
}
