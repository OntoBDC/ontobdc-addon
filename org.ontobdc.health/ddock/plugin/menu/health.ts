import type { MenuEntry } from '@/ontobdc/shared/adapter/menu';
import '@/addon/org.ontobdc.health/ddock/plugin/asset/health.css';
import makeHealth from '@/addon/org.ontobdc.health/ddock/plugin/panel/health';

const healthMenu: MenuEntry = {
  id: 'health',
  icon: `
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
      <path d="M12 21s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 11c0 5.6-7 10-7 10z"/>
      <path d="M12 8v6M9 11h6"/>
    </svg>
  `,
  label: 'nav.health',
  header: 'pane.health.header',
  panel: makeHealth,
};

export default healthMenu;
