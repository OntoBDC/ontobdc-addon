import type { en } from './en';

export default {
  'nav.shop': 'Shop',
  'pane.shop.header': 'SHOP',
  'shop.empty': 'Nada cotizado, comprado o deseado todavía',
  'shop.group.quoted': 'Cotizados',
  'shop.group.bought': 'Comprados',
  'shop.group.wished': 'Deseados',
  'shop.group.actions': 'Acciones de {group}',
  'shop.branch.quotations': 'Cotizaciones',
  'shop.branch.purchases': 'Compras',
  'shop.branch.wishes': 'Deseos',
} satisfies Record<keyof typeof en, string>;
