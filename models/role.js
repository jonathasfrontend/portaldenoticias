import database from 'infra/database.js';
import user from 'models/user.js';
import validator from 'models/validator.js';

const ROLE_FEATURES = Object.freeze({
  reporter: ['create:content:news'],
  // Editor e chefe de redação precisam de `update:content:others` para
  // aprovar/editar a matéria de outra pessoa; sem isso o fluxo de revisão
  // só funcionaria para o próprio autor.
  editor: ['create:content:news', 'review:content', 'update:content:others'],
  chief_editor: [
    'create:content:news',
    'review:content',
    'publish:content',
    'manage:sections',
    'update:content:others',
  ],
  admin: [
    'create:content:news',
    'review:content',
    'publish:content',
    'manage:sections',
    'manage:roles',
    'ban:user',
    'update:content:others',
    'read:firewall',
    'review:firewall',
    'read:user:list',
    'read:votes:others',
    'create:recovery_token:username',
  ],
});

const MANAGED_FEATURES = new Set(Object.values(ROLE_FEATURES).flat());

async function findAllByUserId(userId, options = {}) {
  const cleanValues = validator({ id: userId }, { id: 'required' });

  const query = {
    text: `
      SELECT
        role,
        granted_at
      FROM
        roles
      WHERE
        user_id = $1
      ORDER BY
        granted_at ASC
      ;`,
    values: [cleanValues.id],
  };

  const results = await database.query(query, options);
  return results.rows;
}

async function grant(userId, role, options = {}) {
  const cleanValues = validateRoleInput(userId, role);

  const query = {
    text: `
      INSERT INTO roles
        (user_id, role)
      VALUES
        ($1, $2)
      ON CONFLICT
        (user_id, role)
      DO NOTHING
      RETURNING
        role,
        granted_at
      ;`,
    values: [cleanValues.id, cleanValues.role],
  };

  await database.query(query, options);
  return await syncFeatures(cleanValues.id, options);
}

async function revoke(userId, role, options = {}) {
  const cleanValues = validateRoleInput(userId, role);

  const query = {
    text: `
      DELETE FROM roles
      WHERE
        user_id = $1
        AND role = $2
      ;`,
    values: [cleanValues.id, cleanValues.role],
  };

  await database.query(query, options);
  return await syncFeatures(cleanValues.id, options);
}

// O request de autorização lê `users.features`. Sempre que os papéis mudam,
// recalculamos as features editoriais preservando as features que não são
// controladas por papéis (ex.: `create:session`, `update:user`).
async function syncFeatures(userId, options = {}) {
  const userFound = await user.findOneById(userId, options);
  const rolesFound = await findAllByUserId(userId, options);

  const roleFeatures = rolesFound.flatMap((roleObject) => ROLE_FEATURES[roleObject.role]);

  const preservedFeatures = userFound.features.filter((feature) => !MANAGED_FEATURES.has(feature));
  const nextFeatures = [...new Set([...preservedFeatures, ...roleFeatures])];

  await user.setFeatures(userId, nextFeatures, options);

  return {
    roles: rolesFound.map((roleObject) => roleObject.role),
    features: nextFeatures,
  };
}

function validateRoleInput(userId, role) {
  return validator(
    { id: userId, role },
    {
      id: 'required',
      role: 'required',
    },
  );
}

export default Object.freeze({
  ROLE_FEATURES,
  findAllByUserId,
  grant,
  revoke,
  syncFeatures,
});
