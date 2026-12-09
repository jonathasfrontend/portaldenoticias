import { ConflictError, NotFoundError, ValidationError } from 'errors';
import database from 'infra/database.js';
import section from 'models/section.js';
import user from 'models/user.js';
import validator from 'models/validator.js';

const TARGET_TYPES = Object.freeze(['section', 'user']);

async function follow(userId, postedFollow, options = {}) {
  const cleanValues = validateFollowInput(userId, postedFollow);

  await throwIfTargetDoesNotExist(cleanValues.target_type, cleanValues.target_id);

  const query = {
    text: `
      INSERT INTO follows
        (user_id, target_type, target_id)
      VALUES
        ($1, $2, $3)
      ON CONFLICT
        (user_id, target_type, target_id)
      DO NOTHING
      RETURNING
        id,
        user_id,
        target_type,
        target_id,
        created_at
      ;`,
    values: [cleanValues.user_id, cleanValues.target_type, cleanValues.target_id],
  };

  const results = await database.query(query, options);

  if (!results.rows.length) {
    throw new ConflictError({
      message: `Você já segue este ${cleanValues.target_type === 'section' ? 'editoria' : 'autor'}.`,
      action: 'Não é necessário seguir novamente.',
      errorLocationCode: 'MODEL:FOLLOW:FOLLOW:ALREADY_FOLLOWING',
      key: 'target_id',
    });
  }

  return results.rows[0];
}

async function unfollow(userId, postedFollow, options = {}) {
  const cleanValues = validateFollowInput(userId, postedFollow);

  const query = {
    text: `
      DELETE FROM follows
      WHERE
        user_id = $1
        AND target_type = $2
        AND target_id = $3
      RETURNING
        id,
        user_id,
        target_type,
        target_id,
        created_at
      ;`,
    values: [cleanValues.user_id, cleanValues.target_type, cleanValues.target_id],
  };

  const results = await database.query(query, options);
  return results.rows[0] ?? null;
}

async function findAllByUserId(userId, options = {}) {
  const cleanValues = validator({ id: userId }, { id: 'required' });

  const query = {
    text: `
      SELECT
        follows.id,
        follows.target_type,
        follows.target_id,
        follows.created_at,
        sections.slug as section_slug,
        sections.name as section_name,
        target_user.username as user_username
      FROM
        follows
      LEFT JOIN
        sections ON follows.target_type = 'section' AND sections.id = follows.target_id
      LEFT JOIN
        users as target_user ON follows.target_type = 'user' AND target_user.id = follows.target_id
      WHERE
        follows.user_id = $1
      ORDER BY
        follows.created_at DESC
      ;`,
    values: [cleanValues.id],
  };

  const results = await database.query(query, options);
  return results.rows;
}

async function isFollowing(userId, targetType, targetId, options = {}) {
  const cleanValues = validateFollowInput(userId, { target_type: targetType, target_id: targetId });

  const query = {
    text: `
      SELECT
        id
      FROM
        follows
      WHERE
        user_id = $1
        AND target_type = $2
        AND target_id = $3
      LIMIT 1
      ;`,
    values: [cleanValues.user_id, cleanValues.target_type, cleanValues.target_id],
  };

  const results = await database.query(query, options);
  return results.rows.length > 0;
}

function validateFollowInput(userId, postedFollow) {
  if (!userId) {
    throw new ValidationError({
      message: 'Nenhum usuário foi informado para executar esta operação.',
      action: 'Faça login para seguir editorias e autores.',
      errorLocationCode: 'MODEL:FOLLOW:VALIDATE_INPUT:USER_NOT_FOUND',
      statusCode: 401,
      key: 'user_id',
    });
  }

  return validator(
    {
      user_id: userId,
      target_type: postedFollow?.target_type,
      target_id: postedFollow?.target_id,
    },
    {
      user_id: 'required',
      target_type: 'required',
      target_id: 'required',
    },
  );
}

async function throwIfTargetDoesNotExist(targetType, targetId) {
  if (!TARGET_TYPES.includes(targetType)) {
    throw new ValidationError({
      message: `O "target_type" informado é inválido.`,
      action: 'Utilize "section" ou "user".',
      errorLocationCode: 'MODEL:FOLLOW:TARGET_TYPE:INVALID',
      key: 'target_type',
    });
  }

  if (targetType === 'user') {
    // `findOneById` retorna undefined para usuário remoto; error 400 é o
    // comportamento esperado do validator (aqui só interessa a não existência).
    let userFound;

    try {
      userFound = await user.findOneById(targetId);
    } catch (error) {
      if (!(error instanceof NotFoundError)) throw error;
      userFound = null;
    }

    if (!userFound) {
      throw new ValidationError({
        message: 'O usuário informado para seguir não existe.',
        action: 'Verifique o "target_id" e tente novamente.',
        errorLocationCode: 'MODEL:FOLLOW:TARGET:USER_NOT_FOUND',
        key: 'target_id',
      });
    }

    return;
  }

  const sectionFound = await section.findOneById(targetId);

  if (!sectionFound) {
    throw new ValidationError({
      message: 'A editoria informada para seguir não existe.',
      action: 'Verifique o "target_id" e tente novamente.',
      errorLocationCode: 'MODEL:FOLLOW:TARGET:SECTION_NOT_FOUND',
      key: 'target_id',
    });
  }
}

export default Object.freeze({
  follow,
  unfollow,
  findAllByUserId,
  isFollowing,
});
