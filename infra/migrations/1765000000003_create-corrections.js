exports.up = (pgm) => {
  pgm.createTable('corrections', {
    id: {
      type: 'uuid',
      default: pgm.func('gen_random_uuid()'),
      notNull: true,
      primaryKey: true,
    },

    content_id: {
      type: 'uuid',
      notNull: true,
      references: 'contents(id)',
      onDelete: 'CASCADE',
    },

    owner_id: {
      type: 'uuid',
      notNull: true,
      references: 'users(id)',
    },

    text: {
      type: 'text',
      notNull: true,
    },

    created_at: {
      type: 'timestamptz',
      notNull: true,
      default: pgm.func("(now() at time zone 'utc')"),
    },
  });

  pgm.createIndex('corrections', ['content_id', 'created_at']);
};

exports.down = (pgm) => {
  pgm.dropTable('corrections');
};
