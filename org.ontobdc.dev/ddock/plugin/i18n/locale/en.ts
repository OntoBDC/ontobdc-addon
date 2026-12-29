/**
 * The words of the Dev addon, in English. The keys below are added to the
 * message keys of the application.
 */
export const en = {
  'nav.dev': 'Development',
  'pane.dev.header': 'DEVELOPMENT',
  'dev.group.applications': 'Applications',
  'dev.group.actions': 'Actions of {group}',
};

declare module '@/ontobdc/shared/plugin/i18n' {
  // eslint-disable-next-line @typescript-eslint/no-empty-object-type
  interface AddonMessages extends Record<keyof typeof en, string> {}
}

export default en;
