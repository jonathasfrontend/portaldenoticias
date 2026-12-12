import database from 'infra/database.js';

async function findPublishedContents() {
  const query = {
    text: `
      SELECT
        users.username as owner_username,
        contents.slug,
        GREATEST(
          contents.updated_at,
          COALESCE(MAX(corrections.created_at), contents.updated_at)
        ) as lastmod
      FROM
        contents
      INNER JOIN
        users ON contents.owner_id = users.id
      LEFT JOIN
        corrections ON corrections.content_id = contents.id
      WHERE
        contents.parent_id IS NULL
        AND contents.status IN ('published', 'corrected')
        AND contents.type IN ('content', 'news')
      GROUP BY
        contents.id,
        users.username
      ORDER BY
        lastmod DESC
      LIMIT
        50000
      ;`,
  };

  const results = await database.query(query);
  return results.rows;
}

export default Object.freeze({
  findPublishedContents,
});
