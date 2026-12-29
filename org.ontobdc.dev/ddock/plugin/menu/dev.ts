import type { MenuEntry } from '@/ontobdc/shared/adapter/menu';
import makeDev from '@/addon/org.ontobdc.dev/ddock/plugin/panel/dev';

const devMenu: MenuEntry = {
  id: 'dev',
  icon: `
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
      <path d="M8 7l-5 5 5 5"/>
      <path d="M16 7l5 5-5 5"/>
      <path d="M14 4l-4 16"/>
    </svg>
  `,
  label: 'nav.dev',
  header: 'pane.dev.header',
  panel: makeDev,
};

export default devMenu;
