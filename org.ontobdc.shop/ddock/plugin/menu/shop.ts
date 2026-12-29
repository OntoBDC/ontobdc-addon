import type { MenuEntry } from '@/ontobdc/shared/adapter/menu';
import makeShop from '@/addon/org.ontobdc.shop/ddock/plugin/panel/shop';

const shopMenu: MenuEntry = {
  id: 'shop',
  icon: `
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
      <path d="M5 8h14l-1 12H6L5 8z"/>
      <path d="M9 10V7a3 3 0 0 1 6 0v3"/>
    </svg>
  `,
  label: 'nav.shop',
  header: 'pane.shop.header',
  panel: makeShop,
};

export default shopMenu;
