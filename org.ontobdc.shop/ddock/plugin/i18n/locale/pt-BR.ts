import type { en } from './en';

export default {
  'nav.shop': 'Shop',
  'pane.shop.header': 'SHOP',
  'shop.empty': 'Nada cotado, comprado ou desejado ainda',
  'shop.group.quoted': 'Cotados',
  'shop.group.bought': 'Comprados',
  'shop.group.wished': 'Desejados',
  'shop.group.actions': 'Ações de {group}',
  'shop.branch.quotations': 'Cotações',
  'shop.branch.purchases': 'Compras',
  'shop.branch.wishes': 'Desejos',
} satisfies Record<keyof typeof en, string>;
