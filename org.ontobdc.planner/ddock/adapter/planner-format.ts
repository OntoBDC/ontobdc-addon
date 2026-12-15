/** The entity types of the groups of the Planner panel. */
const TYPE_BASE = 'http://datacenter.app.br/ontology/domain/planner/taxonomy/type.ttl#';
export const APPOINTMENT_ENTITY_TYPE = `${TYPE_BASE}Appointment`;
export const CONTEXT_ENTITY_TYPE = `${TYPE_BASE}Context`;

/** The contexts, as the tree the facade says: the ontology decides what is below each one. */
export const CONTEXT_TREE_COMMAND = 'ontobdc container --entity context --tree';

/** The entity type whose tree a tree command lists, by the command. */
export const TREE_COMMAND_ENTITIES: Readonly<Record<string, string>> = {
  [CONTEXT_TREE_COMMAND]: CONTEXT_ENTITY_TYPE,
};

/** The values the availability of a context takes: the identifiers of the subclasses of ContextAvailability. */
export const AVAILABILITY_ON_SITE = 'on_site';
export const AVAILABILITY_REMOTE = 'remote';
export const AVAILABILITY_BLOCKED = 'blocked';

/** The capability that works out the free time, and the command that runs it: the days it looks at are an input it requires, and are told here. */
export const FREE_TIME_CAPABILITY = 'org.ontobdc.planner.plugin.capability.transformation.target.free_time_calculated';
export const AVAILABILITY_DAYS = 7;
export const AVAILABILITY_COMMAND = `ontobdc run --capability ${FREE_TIME_CAPABILITY} --days ${AVAILABILITY_DAYS}`;
/** The view of the left pane the Planner is. */
export const PLANNER_VIEW = 'planner';
/** The Dockview panel id of the tab of a day of the availability: `plannerday-<YYYY-MM-DD>`; it has no colon, so the tab is not taken for the tab of a file. */
export const DAY_ID_PREFIX = 'plannerday-';
/** The panel component of that tab. */
export const DAY_COMPONENT = 'planner_day';
