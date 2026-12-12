import { NotFoundError, ValidationError } from 'errors';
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

  if (cleanValues.parent_id) {
    const parent = await findOneById(cleanValues.parent_id);

    if (!parent) {
      throw new ValidationError({
        message: `A editoria pai informada não foi encontrada no sistema.`,
        action: `Utilize um "parent_id" que aponte para uma editoria existente.`,
        stack: new Error().stack,
        errorLocationCode: 'MODEL:SECTION:CREATE:PARENT_NOT_FOUND',
        statusCode: 422,
        key: 'parent_id',
      });
    }
  }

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

// P2.2 / MISS-011: slug é imutável — é a identidade das URLs
// /editoria/[slug], sem redirect previsto. PATCH aceita só name/position/parent_id.
async function update(id, postedSection) {
  const cleanValues = validator(postedSection, {
    name: 'optional',
    position: 'optional',
    parent_id: 'optional',
  });

  const existingSection = await findOneById(id);

  if (!existingSection) {
    throw new NotFoundError({
      message: `A editoria informada não foi encontrada no sistema.`,
      action: `Verifique se o "id" está digitado corretamente.`,
      stack: new Error().stack,
      errorLocationCode: 'MODEL:SECTION:UPDATE:NOT_FOUND',
      key: 'id',
    });
  }

  if (cleanValues.parent_id) {
    if (cleanValues.parent_id === id) {
      throw new ValidationError({
        message: `Uma editoria não pode ser filha de si mesma.`,
        action: `Utilize um "parent_id" diferente do "id" da própria editoria.`,
        stack: new Error().stack,
        errorLocationCode: 'MODEL:SECTION:UPDATE:PARENT_SAME_AS_ID',
        statusCode: 422,
        key: 'parent_id',
      });
    }

    const parent = await findOneById(cleanValues.parent_id);

    if (!parent) {
      throw new ValidationError({
        message: `A editoria pai informada não foi encontrada no sistema.`,
        action: `Utilize um "parent_id" que aponte para uma editoria existente.`,
        stack: new Error().stack,
        errorLocationCode: 'MODEL:SECTION:UPDATE:PARENT_NOT_FOUND',
        statusCode: 422,
        key: 'parent_id',
      });
    }
  }

  // O validator aplica .default(0) em "position": sem este guard, um PATCH
  // só de nome resetaria a posição para zero. Presença é lida no payload
  // bruto.
  const positionValue = postedSection.position === undefined ? null : cleanValues.position;

  const query = {
    text: `
      UPDATE sections
      SET
        name = COALESCE($1, name),
        position = COALESCE($2, position),
        parent_id = COALESCE($3, parent_id)
      WHERE
        id = $4
      RETURNING
        id,
        slug,
        name,
        position,
        parent_id,
        created_at
      ;`,
    values: [cleanValues.name, positionValue, cleanValues.parent_id, id],
  };

  const results = await database.query(query);
  return results.rows[0];
}

export default Object.freeze({
  findAll,
  findOneBySlug,
  findOneById,
  create,
  update,
});
