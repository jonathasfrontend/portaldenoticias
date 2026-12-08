exports.up = (pgm) => {
  pgm.createTable(
    'roles',
    {
      user_id: {
        type: 'uuid',
        notNull: true,
        references: 'users(id)',
        onDelete: 'CASCADE',
      },

      role: {
        type: 'text',
        notNull: true,
        check: `role IN ('reporter', 'editor', 'chief_editor', 'admin')`,
      },

      granted_at: {
        type: 'timestamptz',
        notNull: true,
        default: pgm.func('NOW()'),
      },
    },
    {
      constraints: {
        primaryKey: ['user_id', 'role'],
      },
    },
  );

  pgm.createIndex('roles', ['user_id']);

  // Preserva o acesso de quem já era administrador antes dos papéis existirem
  // (a feature `ban:user` é o marcador histórico de admin neste fork).
  pgm.sql(`
    INSERT INTO roles (user_id, role)
    SELECT id, 'admin' FROM users WHERE 'ban:user' = ANY(features)
    ON CONFLICT (user_id, role) DO NOTHING;
  `);

  pgm.sql(`
    UPDATE users
    SET features = array_append(features, 'manage:roles')
    WHERE 'ban:user' = ANY(features)
      AND NOT ('manage:roles' = ANY(features));
  `);
};

exports.down = (pgm) => {
  pgm.dropTable('roles');
};
