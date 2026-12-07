import database from 'infra/database.js';
import validator from 'models/validator.js';

async function findAll() {
  const query = {
    text: `
      SELECT
        id,
        slug,
        name,
        position,
        parent_id,
        created_at
      FROM
        sections
      ORDER BY
        position ASC,
        name ASC
      ;`,
  };

  const results = await database.query(query);
  return results.rows;
}

async function findOneBySlug(slug) {
  const cleanValues = validator({ slug }, { slug: 'required' });

  const query = {
    text: `
      SELECT
        id,
        slug,
        name,
        position,
        parent_id,
        created_at
      FROM
        sections
      WHERE
        slug = $1
      LIMIT 1
      ;`,
    values: [cleanValues.slug],
  };

  const results = await database.query(query);
  return results.rows[0];
}

async function findOneById(id) {
  const cleanValues = validator({ id }, { id: 'required' });

  const query = {
    text: `
      SELECT
        id,
        slug,
        name,
        position,
        parent_id,
        created_at
      FROM
        sections
      WHERE
        id = $1
      LIMIT 1
      ;`,
    values: [cleanValues.id],
  };

  const results = await database.query(query);
  return results.rows[0];
}

async function create(postedSection) {
  const cleanValues = validator(postedSection, {
    slug: 'required',
    name: 'required',
    position: 'optional',
    parent_id: 'optional',
  });

  const query = {
    text: `
      INSERT INTO sections
        (slug, name, position, parent_id)
      VALUES
        ($1, $2, $3, $4)
      RETURNING
        id,
        slug,
        name,
        position,
        parent_id,
        created_at
      ;`,
    values: [cleanValues.slug, cleanValues.name, cleanValues.position, cleanValues.parent_id],
  };

  const results = await database.query(query);
  return results.rows[0];
}

export default Object.freeze({
  findAll,
  findOneBySlug,
  findOneById,
  create,
});
