import { failureMessage, quoted, requestCommand } from '@/ontobdc/shared/adapter/command-request';
import { entityGroupsOf } from '@/ontobdc/shared/adapter/container-format';
import { eventBus } from '@/ontobdc/shared/adapter/event-bus';
import { CONTAINER_ENTITY_COMMAND } from '@/ontobdc/shared/domain/model/container-command';
import type { EntityGroup } from '@/ontobdc/shared/domain/model/entity';

const jsonOf = (values: Record<string, string>): string => JSON.stringify(values).replaceAll("'", '\\u0027');

const groupsOfAnswer = (stdout: unknown): EntityGroup[] => {
  const groups = entityGroupsOf(stdout);
  if (!groups) throw new Error('The entity command did not answer with datasets.');
  return groups;
};

/** Reads the entities of the container again and publishes them. */
export const refreshEntities = async (source: string): Promise<EntityGroup[]> => {
  const read = await requestCommand(CONTAINER_ENTITY_COMMAND, source);
  const groups = groupsOfAnswer(read.stdout);
  eventBus.publish('presentation.container.entities.found', source, { groups });
  return groups;
};

/** Makes sure the container has a dataset of the type, then reads the entities again. */
export const ensureDataset = async (identifier: string, entityType: string, source: string): Promise<EntityGroup[]> => {
  const current = await refreshEntities(source);
  if (current.some((group) => group.entityTypes.includes(entityType))) return current;
  await requestCommand(`ontobdc container --entity ${quoted(identifier)} --dataset`, source);
  const groups = await refreshEntities(source);
  if (!groups.some((group) => group.entityTypes.includes(entityType))) {
    throw new Error(`The container still has no dataset that holds ${entityType}.`);
  }
  return groups;
};

/** Creates an entity of the type and answers its global id. */
export const createEntity = async (identifier: string, values: Record<string, string>, source: string): Promise<string> => {
  if (Object.keys(values).length === 0) throw new Error(`The request to create a ${identifier} carries no values.`);
  const result = await requestCommand(`${CONTAINER_ENTITY_COMMAND} ${quoted(identifier)} --create '${jsonOf(values)}'`, source);
  const response = result.stdout;
  const content = response && typeof response === 'object' && !Array.isArray(response) ? (response as { content?: unknown }).content : null;
  const id = content && typeof content === 'object' && !Array.isArray(content) && typeof (content as { global_id?: unknown }).global_id === 'string'
    ? (content as { global_id: string }).global_id
    : '';
  if (!id) throw new Error('The command did not answer the global id of the new entity.');
  return id;
};

/** Saves the given fields of an entity. */
export const updateEntity = async (id: string, changes: Record<string, string>, source: string): Promise<void> => {
  if (!id) throw new Error('The save request carries no entity id.');
  if (Object.keys(changes).length === 0) throw new Error('The save request carries no changes.');
  await requestCommand(`${CONTAINER_ENTITY_COMMAND} ${quoted(id)} --update '${jsonOf(changes)}'`, source);
};

/** Removes an entity of the container. */
export const deleteEntity = async (id: string, source: string): Promise<void> => {
  if (!id) throw new Error('The delete request carries no entity id.');
  await requestCommand(`ontobdc container --entity ${quoted(id)} --delete`, source);
};

/**
 * Removes the entities a writing that failed had made, and throws what made it fail. One that cannot be removed is told in the error,
 * with the id of each, for the person to remove.
 */
export const undoCreated = async (ids: string[], cause: unknown, source: string): Promise<never> => {
  const left: string[] = [];
  for (const id of ids) {
    try {
      await deleteEntity(id, source);
    } catch (error) {
      left.push(`${id} (${failureMessage(error)})`);
    }
  }
  await refreshEntities(source);
  if (left.length > 0) throw new Error(`${failureMessage(cause)} What had been created could not be removed: ${left.join(', ')}.`);
  throw cause;
};
