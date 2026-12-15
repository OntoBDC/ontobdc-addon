import type { en } from './en';

export default {
  'nav.planner': 'Planner',
  'pane.planner.header': 'PLANNER',
  'planner.empty': 'Abre un contenedor para planificar su tiempo',
  'planner.group.schedule': 'Agenda',
  'planner.group.contexts': 'Contextos',
  'planner.group.actions': 'Acciones de {group}',
  'planner.group.availability': 'Disponibilidad',
  'planner.schedule.empty': 'Nada agendado todavía',
  'planner.contexts.empty': 'Ningún contexto todavía',
  'planner.availability.empty': 'Ningún horario libre que mostrar todavía',
  'planner.day.kind': 'Disponibilidad',
  'planner.day.empty': 'Ningún horario libre este día',
  'planner.day.waiting': 'Calculando el horario libre…',
  'planner.day.on_site': 'Localidad',
  'planner.day.remote': 'Remoto',
} satisfies Record<keyof typeof en, string>;
