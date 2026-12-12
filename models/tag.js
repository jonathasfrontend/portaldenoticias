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

async function findAll() {
  const query = {
    text: `
      SELECT
        id,
        slug,
        name
      FROM
        tags
      ORDER BY
        name ASC
      LIMIT 200
      ;`,
  };

  const results = await database.query(query);
  return results.rows;
}

async function findAllByContentId(contentId) {
  const cleanValues = validator({ content_id: contentId }, { content_id: 'required' });

  const query = {
    text: `
      SELECT
        tags.id,
        tags.slug,
        tags.name
      FROM
        content_tags
      INNER JOIN
        tags ON tags.id = content_tags.tag_id
      WHERE
        content_tags.content_id = $1
      ORDER BY
        tags.name ASC
      ;`,
    values: [cleanValues.content_id],
  };

  const results = await database.query(query);
  return results.rows;
}

async function removeContents(contentId, keepTagIds) {
  const cleanValues = validator(
    { content_id: contentId, keep_tag_ids: keepTagIds },
    {
      content_id: 'required',
      keep_tag_ids: 'optional',
    },
  );

  const query = {
    text: `
      DELETE FROM
        content_tags
      WHERE
        content_id = $1
        AND tag_id <> ALL($2)
      RETURNING
        content_id,
        tag_id
      ;`,
    values: [cleanValues.content_id, cleanValues.keep_tag_ids ?? []],
  };

  const results = await database.query(query);
  return results.rows;
}

async function create(postedTag, options = {}) {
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

  const results = await database.query(query, options);
  return results.rows[0];
}

async function addContent(contentId, tagId, options = {}) {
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

  const results = await database.query(query, options);
  return results.rows[0] ?? cleanValues;
}

export default Object.freeze({
  findOneBySlug,
  findAll,
  findAllByContentId,
  create,
  addContent,
  removeContents,
});
