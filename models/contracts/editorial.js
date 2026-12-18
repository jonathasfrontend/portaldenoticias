// @ts-check

/**
 * Contrato frontend↔API do conteúdo editorial (spec §11.2). Fonte de tipos
 * apenas — a validação de execução continua no Joi (models/validator.js) e no
 * authorization.filterOutput.
 *
 * Os campos espelham o pipeline real de `GET /api/v1/editorial/contents`:
 * SELECT de `findEditorialQueue` (models/editorial.js) → schema `content` do
 * validator (stripUnknown) → `removeEmptyEditorialFields` (models/authorization.js)
 * → JSON. Campos editoriais vazios são removidos do output (não viram `null`),
 * por isso aparecem como propriedades opcionais.
 *
 * @typedef {'draft'|'in_review'|'scheduled'|'published'} EditorialStatus
 * @typedef {'news'|'analysis'|'opinion'|'tutorial'} ContentKind
 *
 * @typedef {object} EditorialContent
 * @property {string} id
 * @property {string} owner_id
 * @property {string} owner_username
 * @property {string} [section_id] UUID da editoria; removido quando null.
 * @property {string} slug
 * @property {string} title
 * @property {string} body
 * @property {EditorialStatus} status
 * @property {'news'} type A fila filtra `contents.type = 'news'`.
 * @property {ContentKind} [kind] Removido quando null.
 * @property {string} [subtitle] Removido quando null.
 * @property {string} [summary] Removido quando null.
 * @property {string} [credit] Removido quando null.
 * @property {string|null} source_url Pode vir null (não é removido).
 * @property {string} [hero_image_url] Removido quando null.
 * @property {string} [hero_image_alt] Removido quando null.
 * @property {string} [caption] Removido quando null.
 * @property {string} [embed_url] Removido quando null.
 * @property {string} [variant] Removido quando null.
 * @property {boolean} [is_breaking] Só aparece quando true.
 * @property {number} [editorial_priority] Só aparece quando truthy (0 é omitido).
 * @property {string} [scheduled_at] ISO 8601; só aparece quando truthy.
 * @property {string|null} published_at
 * @property {string|null} deleted_at
 * @property {string} created_at
 * @property {string} updated_at
 * @property {boolean} [is_premium] Adicionado por applyPaywall em análise premium sem acesso integral.
 *
 * @typedef {EditorialContent[]} EditorialContentList
 */

export {};
