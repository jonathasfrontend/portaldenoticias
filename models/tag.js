import database from 'infra/database.js';
import validator from 'models/validator.js';

async function findOneBySlug(slug) {
  const cleanValues = validator({ slug }, { slug: 'required' });

  const query = {
    text: `
      SELECT
        id,
        slug,
        name
      FROM
        tags
      WHERE
        slug = $1
      LIMIT 1
      ;`,
    values: [cleanValues.slug],
  };

  const results = await database.query(query);
  return results.rows[0];
}

async function create(postedTag) {
  const cleanValues = validator(postedTag, {
    slug: 'required',
    name: 'required',
  });

  const query = {
    text: `
      INSERT INTO tags
        (slug, name)
      VALUES
        ($1, $2)
      RETURNING
        id,
        slug,
        name
      ;`,
    values: [cleanValues.slug, cleanValues.name],
  };

  const results = await database.query(query);
  return results.rows[0];
}

async function addContent(contentId, tagId) {
  const cleanValues = validator(
    { content_id: contentId, tag_id: tagId },
    {
      content_id: 'required',
      tag_id: 'required',
    },
  );

  const query = {
    text: `
      INSERT INTO content_tags
        (content_id, tag_id)
      VALUES
        ($1, $2)
      ON CONFLICT
        (content_id, tag_id)
      DO NOTHING
      RETURNING
        content_id,
        tag_id
      ;`,
    values: [cleanValues.content_id, cleanValues.tag_id],
  };

  const results = await database.query(query);
  return results.rows[0] ?? cleanValues;
}

export default Object.freeze({
  findOneBySlug,
  create,
  addContent,
});
