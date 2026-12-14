import type { MenuEntry } from '@/ontobdc/shared/adapter/menu';
import '@/addon/org.ontobdc.planner/ddock/plugin/asset/planner.css';
import makePlanner from '@/addon/org.ontobdc.planner/ddock/plugin/panel/planner';

const plannerMenu: MenuEntry = {
  id: 'planner',
  icon: `
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
      <path d="M6 3h12M6 21h12"/>
      <path d="M7 3c0 4 3 6 5 9-2 3-5 5-5 9"/>
      <path d="M17 3c0 4-3 6-5 9 2 3 5 5 5 9"/>
    </svg>
  `,
  label: 'nav.planner',
  header: 'pane.planner.header',
  panel: makePlanner,
};

export default plannerMenu;
