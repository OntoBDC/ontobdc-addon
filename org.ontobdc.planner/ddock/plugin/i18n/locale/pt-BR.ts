import type { en } from './en';

export default {
  'nav.planner': 'Planner',
  'pane.planner.header': 'PLANNER',
  'planner.empty': 'Abra um container para planejar o tempo dele',
  'planner.group.schedule': 'Agenda',
  'planner.group.contexts': 'Contextos',
  'planner.group.actions': 'Ações de {group}',
  'planner.group.availability': 'Disponibilidade',
  'planner.schedule.empty': 'Nada agendado ainda',
  'planner.contexts.empty': 'Nenhum contexto ainda',
  'planner.availability.empty': 'Nenhum horário livre para mostrar ainda',
  'planner.day.kind': 'Disponibilidade',
  'planner.day.empty': 'Nenhum horário livre neste dia',
  'planner.day.waiting': 'Calculando o horário livre…',
  'planner.day.on_site': 'Localidade',
  'planner.day.remote': 'Remoto',
} satisfies Record<keyof typeof en, string>;
