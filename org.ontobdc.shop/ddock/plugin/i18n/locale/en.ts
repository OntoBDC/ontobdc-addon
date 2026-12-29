/**
 * The words of the Shop addon, in English. The core reads every
 * plugin/i18n/locale file of the addons, by the name of the file, and the keys
 * below are added to the message keys of the application.
 */
export const en = {
  'nav.shop': 'Shop',
  'pane.shop.header': 'SHOP',
  'shop.empty': 'Nothing quoted, bought or wished yet',
  'shop.group.quoted': 'Quoted',
  'shop.group.bought': 'Bought',
  'shop.group.wished': 'Wished',
  'shop.group.actions': 'Actions of {group}',
  'shop.branch.quotations': 'Quotations',
  'shop.branch.purchases': 'Purchases',
  'shop.branch.wishes': 'Wishes',
};

declare module '@/ontobdc/shared/plugin/i18n' {
  // eslint-disable-next-line @typescript-eslint/no-empty-object-type
  interface AddonMessages extends Record<keyof typeof en, string> {}
}

export default en;
