exports.up = (pgm) => {
  pgm.createTable('follows', {
    id: {
      type: 'uuid',
      default: pgm.func('gen_random_uuid()'),
      notNull: true,
      primaryKey: true,
    },

    user_id: {
      type: 'uuid',
      notNull: true,
      references: 'users(id)',
      onDelete: 'CASCADE',
    },

    target_type: {
      type: 'text',
      notNull: true,
      check: "target_type IN ('section', 'user')",
    },

    // Sem FK polimórfica: o alvo é `sections(id)` ou `users(id)` conforme
    // `target_type`. A integridade é validada no model antes do INSERT.
    target_id: {
      type: 'uuid',
      notNull: true,
    },

    created_at: {
      type: 'timestamptz',
      notNull: true,
      default: pgm.func("(now() at time zone 'utc')"),
    },
  });

  pgm.addConstraint('follows', 'follows_user_target_unique', {
    unique: ['user_id', 'target_type', 'target_id'],
  });

  pgm.createIndex('follows', ['target_type', 'target_id']);
  pgm.createIndex('follows', 'user_id');
};

exports.down = (pgm) => {
  pgm.dropTable('follows');
};
