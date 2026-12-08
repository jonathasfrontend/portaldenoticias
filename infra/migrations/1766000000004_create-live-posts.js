exports.up = (pgm) => {
  pgm.createTable('live_posts', {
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

    body: {
      type: 'text',
      notNull: true,
    },

    created_at: {
      type: 'timestamptz',
      notNull: true,
      default: pgm.func('NOW()'),
    },
  });

  pgm.createIndex('live_posts', ['content_id', 'created_at']);
};

exports.down = (pgm) => {
  pgm.dropTable('live_posts');
};
