import type { MenuEntry } from '@/ontobdc/shared/adapter/menu';
import '@/addon/org.ontobdc.finance/ddock/plugin/asset/finance.css';
import makeFinance from '@/addon/org.ontobdc.finance/ddock/plugin/panel/finance';

const financeMenu: MenuEntry = {
  id: 'finance',
  icon: `
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
      <rect x="3" y="6" width="18" height="13" rx="2"/>
      <path d="M3 10h18"/>
      <path d="M7 15h4"/>
    </svg>
  `,
  label: 'nav.finance',
  header: 'pane.finance.header',
  panel: makeFinance,
};

export default financeMenu;
