import database from 'infra/database.js';
import pagination from 'models/pagination.js';
import validator from 'models/validator.js';

const FEED_FIELDS = `
  contents.id,
  contents.owner_id,
  contents.parent_id,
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
  contents.created_at,
  contents.updated_at,
  contents.published_at,
  contents.deleted_at,
  contents.scheduled_at,
  contents.is_breaking,
  contents.editorial_priority,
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
  ) as children_deep_count,
  COUNT(*) OVER()::INTEGER as total_rows
`;

async function findFeed(userId, values = {}, options = {}) {
  const cleanValues = validator(
    { id: userId, page: values.page, per_page: values.per_page },
    {
      id: 'required',
      page: 'optional',
      per_page: 'optional',
    },
  );

  const page = cleanValues.page ?? 1;
  const perPage = cleanValues.per_page ?? 30;

  const query = {
    text: `
      SELECT
        ${FEED_FIELDS}
      FROM
        contents
      INNER JOIN
        users ON contents.owner_id = users.id
      LEFT JOIN LATERAL
        get_content_balance_credit_debit(contents.id) tabcoins_count ON true
      WHERE
        contents.parent_id IS NULL
        AND contents.status IN ('published', 'corrected')
        AND contents.type != 'ad'
        AND (
          contents.owner_id IN (
            SELECT target_id FROM follows WHERE user_id = $1 AND target_type = 'user'
          )
          OR contents.section_id IN (
            SELECT target_id FROM follows WHERE user_id = $1 AND target_type = 'section'
          )
        )
      ORDER BY
        contents.published_at DESC
      LIMIT $2 OFFSET $3
      ;`,
    values: [cleanValues.id, perPage, (page - 1) * perPage],
  };

  const results = await database.query(query, options);
  const totalRows = results.rows[0]?.total_rows ?? 0;

  for (const row of results.rows) {
    delete row.total_rows;
  }

  return {
    rows: results.rows,
    pagination: pagination.get({ total_rows: totalRows, page, per_page: perPage }),
  };
}

export default Object.freeze({
  findFeed,
});
