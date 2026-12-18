import { EDITORIAL_QUEUE_STATUSES, EDITORIAL_STATUS_TRANSITIONS } from 'constants/content-status.js';
import { UnprocessableEntityError } from 'errors';
import database from 'infra/database.js';
import authorization from 'models/authorization.js';

// O fluxo editorial (`type = 'news'`) exige revisão antes da publicação.
// Conteúdo comunitário (`type = 'content'`) mantém o fluxo atual.
function validateStatusTransition(oldContent, newContent, user) {
  const oldStatus = oldContent.status;
  const newStatus = newContent.status;

  if (!newStatus || oldStatus === newStatus || newContent.type !== 'news' || newStatus === 'deleted') {
    return;
  }

  // Usuários sem vínculo editorial mantêm o fluxo comunitário atual: podem
  // seguir publicando `news` sem passar pelo workflow. O fluxo rígido vale
  // para a redação (quem possui `create:content:news`).
  if (!user || !authorization.can(user, 'create:content:news')) {
    return;
  }

  const allowedStatuses = EDITORIAL_STATUS_TRANSITIONS[oldStatus] ?? [];

  if (!allowedStatuses.includes(newStatus)) {
    throw new UnprocessableEntityError({
      message: `A transição de status "${oldStatus}" para "${newStatus}" não é permitida para notícias.`,
      action: 'Utilize o fluxo rascunho → revisão → agendado → publicado.',
      stack: new Error().stack,
      errorLocationCode: 'MODEL:CONTENT:VALIDATE_STATUS_TRANSITION:INVALID_TRANSITION',
      key: 'status',
    });
  }

  if (user && !authorization.can(user, 'publish:content')) {
    const isAuthorSendingToReview =
      oldStatus === 'draft' && newStatus === 'in_review' && user.id === oldContent.owner_id;
    // `editor` tem `review:content` (mas não `publish:content`) e é quem
    // aprova a matéria que o repórter enviou para revisão.
    const isEditorApproving =
      authorization.can(user, 'review:content') &&
      oldStatus === 'in_review' &&
      (newStatus === 'published' || newStatus === 'scheduled');

    if (!isAuthorSendingToReview && !isEditorApproving) {
      throw new UnprocessableEntityError({
        message: `Você não possui permissão para mover a notícia de "${oldStatus}" para "${newStatus}".`,
        action: 'Solicite a revisão de um editor antes de publicar.',
        stack: new Error().stack,
        errorLocationCode: 'MODEL:CONTENT:VALIDATE_STATUS_TRANSITION:MISSING_PUBLISH_FEATURE',
        key: 'status',
      });
    }
  }
}

async function findEditorialQueue(statuses = [...EDITORIAL_QUEUE_STATUSES]) {
  const query = {
    text: `
      SELECT
        contents.id,
        contents.owner_id,
        contents.section_id,
        contents.slug,
        contents.title,
        contents.body,
        contents.status,
        contents.type,
        contents.kind,
        contents.hero_image_url,
        contents.hero_image_alt,
        contents.caption,
        contents.credit,
        contents.subtitle,
        contents.summary,
        contents.source_url,
        contents.is_breaking,
        contents.scheduled_at,
        contents.editorial_priority,
        contents.embed_url,
        contents.variant,
        contents.created_at,
        contents.updated_at,
        contents.published_at,
        contents.deleted_at,
        users.username as owner_username
      FROM
        contents
      INNER JOIN
        users ON users.id = contents.owner_id
      WHERE
        contents.status = ANY($1)
        AND contents.type = 'news'
      ORDER BY
        contents.updated_at DESC
      LIMIT 100
      ;`,
    values: [statuses],
  };

  const results = await database.query(query);
  return results.rows;
}

async function publishScheduled(options = {}) {
  // Um único UPDATE ... RETURNING substitui o N+1 anterior (findOne + update
  // por linha, PERF-003). A transição é feita pelo relógio: sem revisão, sem
  // usuário e sem crédito de TabCoins (type `news` é isento por design).
  const query = {
    text: `
      UPDATE
        contents
      SET
        status = 'published',
        published_at = NOW(),
        updated_at = NOW()
      WHERE
        status = 'scheduled'
        AND scheduled_at <= NOW()
      RETURNING
        id,
        slug,
        owner_id,
        type
      ;`,
  };

  const results = await database.query(query, options);

  const rows = results.rows;

  // Mantém o contrato anterior (array de ids) e anexa os dados de rota para
  // a revalidação de CDN feita pelo chamador (rota HTTP de job).
  return rows.map((row) => ({
    id: row.id,
    slug: row.slug,
    owner_id: row.owner_id,
    type: row.type,
  }));
}

export default Object.freeze({
  validateStatusTransition,
  findEditorialQueue,
  publishScheduled,
});
