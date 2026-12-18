// Fonte única de status de conteúdo (spec §11.1): validador, rotas e modelos
// consomem daqui. SQL pode manter literais; JS não.
export const CONTENT_STATUSES = Object.freeze([
  'draft',
  'in_review',
  'scheduled',
  'published',
  'corrected',
  'deleted',
  'firewall',
]);

export const PUBLIC_CONTENT_STATUSES = Object.freeze(['published', 'corrected']);

// Whitelist do filtro ?status= da rota editorial (aba Publicadas incluída — BUG-006).
export const EDITORIAL_PANEL_STATUSES = Object.freeze(['draft', 'in_review', 'scheduled', 'published']);

// Default da fila editorial quando não há ?status.
export const EDITORIAL_QUEUE_STATUSES = Object.freeze(['draft', 'in_review', 'scheduled']);

export const DELETED_STATUS = 'deleted';
export const FIREWALL_STATUS = 'firewall';

// Fidelidade ao TRD da Fase 1 (`05-fase-1-redacao.md` item 2).
export const EDITORIAL_STATUS_TRANSITIONS = Object.freeze({
  draft: ['in_review', 'deleted'],
  in_review: ['draft', 'scheduled', 'published', 'deleted'],
  scheduled: ['published', 'deleted'],
  published: ['corrected', 'deleted'],
  corrected: ['published', 'deleted'],
});
