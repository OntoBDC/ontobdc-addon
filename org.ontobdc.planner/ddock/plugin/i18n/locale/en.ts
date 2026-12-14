/**
 * The words of the Planner addon, in English. The core reads every
 * plugin/i18n/locale file of the addons, by the name of the file, and the keys
 * below are added to the message keys of the application.
 */
export const en = {
  'nav.planner': 'Planner',
  'pane.planner.header': 'PLANNER',
  'planner.empty': 'Open a container to plan its time',
  'planner.group.schedule': 'Schedule',
  'planner.group.contexts': 'Contexts',
  'planner.schedule.empty': 'Nothing scheduled yet',
  'planner.contexts.empty': 'No contexts yet',
};

declare module '@/ontobdc/shared/plugin/i18n' {
  // eslint-disable-next-line @typescript-eslint/no-empty-object-type
  interface AddonMessages extends Record<keyof typeof en, string> {}
}

export default en;
