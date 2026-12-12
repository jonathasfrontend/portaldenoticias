import database from 'infra/database.js';
import validator from 'models/validator.js';
import rankingQueries from 'queries/rankingQueries.js';

const RELATED_LIMIT = 6;
const RELATED_MINIMUM = 3;

const RELATED_FIELDS = `
  contents.id,
  contents.owner_id,
  contents.section_id,
  contents.slug,
  contents.title,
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
  contents.published_at,
  contents.created_at,
  contents.updated_at,
  contents.is_breaking,
  contents.embed_url,
  contents.variant,
  users.username as owner_username,
  tabcoins_count.total_balance as tabcoins,
  tabcoins_count.total_credit as tabcoins_credit,
  tabcoins_count.total_debit as tabcoins_debit,
  (
    SELECT COUNT(*)
    FROM contents as children
    WHERE children.path @> ARRAY[contents.id]
      AND children.status = 'published'
  ) as children_deep_count
`;

// "Leia também": mesma editoria primeiro, depois sobreposição de tags e, como
// desempate, o score de `rankingQueries` (mesma fórmula do ranking global).
// Sem relação suficiente, completa com os mais lidos dos últimos 30 dias.
// A função nunca devolve a própria matéria e nunca devolve bloco vazio quando
// existe qualquer conteúdo publicado para o fallback.
async function findRelated(contentId, options = {}) {
  const cleanValues = validator({ id: contentId }, { id: 'required' });

  const sourceResult = await database.query(
    {
      text: `
        SELECT
          contents.id,
          contents.section_id,
          COALESCE(
            ARRAY_AGG(content_tags.tag_id) FILTER (WHERE content_tags.tag_id IS NOT NULL),
            ARRAY[]::uuid[]
          ) as tag_ids
        FROM
          contents
        LEFT JOIN
          content_tags ON content_tags.content_id = contents.id
        WHERE
          contents.id = $1
        GROUP BY
          contents.id
        LIMIT 1
        ;`,
      values: [cleanValues.id],
    },
    { transaction: options.transaction },
  );

  const source = sourceResult.rows[0];

  if (!source) {
    return [];
  }

  const similarResult = await database.query(
    {
      text: `
        SELECT
          ${RELATED_FIELDS},
          (
            CASE WHEN $2::uuid IS NOT NULL AND contents.section_id = $2 THEN 2 ELSE 0 END
            + (
              SELECT COUNT(*)
              FROM content_tags
              WHERE content_tags.content_id = contents.id
                AND content_tags.tag_id = ANY($3::uuid[])
            )
          ) as relation_score
        FROM
          contents
        INNER JOIN
          users ON contents.owner_id = users.id
        LEFT JOIN LATERAL
          get_content_balance_credit_debit(contents.id) tabcoins_count ON true
        WHERE
          contents.id != $1
          AND contents.parent_id IS NULL
          AND contents.status IN ('published', 'corrected')
          AND contents.type IN ('content', 'news')
          AND contents.published_at > NOW() - INTERVAL '30 days'
        ORDER BY
          relation_score DESC,
          ${rankingQueries.getScoreExpression('contents')} DESC,
          contents.published_at DESC
        LIMIT $4
        ;`,
      values: [source.id, source.section_id, source.tag_ids, RELATED_LIMIT],
    },
    { transaction: options.transaction },
  );

  const related = similarResult.rows;

  if (related.length >= RELATED_MINIMUM) {
    return related;
  }

  const fallbackResult = await database.query(
    {
      text: `
        SELECT
          ${RELATED_FIELDS}
        FROM
          contents
        INNER JOIN
          users ON contents.owner_id = users.id
        LEFT JOIN LATERAL
          get_content_balance_credit_debit(contents.id) tabcoins_count ON true
        WHERE
          contents.id != $1
          AND contents.parent_id IS NULL
          AND contents.status IN ('published', 'corrected')
          AND contents.type IN ('content', 'news')
        ORDER BY
          ${rankingQueries.getScoreExpression('contents')} DESC,
          contents.published_at DESC
        LIMIT $2
        ;`,
      values: [source.id, RELATED_LIMIT],
    },
    { transaction: options.transaction },
  );

  const seenIds = new Set(related.map((row) => row.id));

  for (const row of fallbackResult.rows) {
    if (related.length >= RELATED_LIMIT) break;
    if (seenIds.has(row.id)) continue;

    related.push(row);
    seenIds.add(row.id);
  }

  return related;
}

export default Object.freeze({
  findRelated,
});
