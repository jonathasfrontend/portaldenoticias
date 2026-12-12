const searchContent = `
  WITH found AS (
    SELECT
      contents.id,
      contents.owner_id,
      contents.parent_id,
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
      contents.created_at,
      contents.updated_at,
      contents.published_at,
      contents.deleted_at,
      users.username as owner_username,
      GREATEST(
        ts_rank(contents.search_tsv, websearch_to_tsquery('portuguese', $1)),
        similarity(unaccent(contents.title), unaccent($1))
      ) as rank
    FROM
      contents
    INNER JOIN
      users ON users.id = contents.owner_id
    WHERE
      contents.status IN ('published', 'corrected')
      AND contents.type <> 'ad'
      AND contents.parent_id IS NULL
      AND (
        contents.search_tsv @@ websearch_to_tsquery('portuguese', $1)
        OR unaccent(contents.title) ILIKE '%' || unaccent($1) || '%'
        OR similarity(unaccent(contents.title), unaccent($1)) > 0.2
      )
      AND ($2::uuid IS NULL OR contents.section_id = $2::uuid)
  )
  SELECT
    found.*,
    COUNT(*) OVER()::INTEGER as total_rows
  FROM
    found
  ORDER BY
    rank DESC,
    published_at DESC
  LIMIT $3
  OFFSET $4
  ;
`;

export default Object.freeze({
  searchContent,
});
