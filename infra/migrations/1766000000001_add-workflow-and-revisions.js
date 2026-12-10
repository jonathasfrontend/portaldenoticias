exports.up = (pgm) => {
  pgm.addColumns('contents', {
    scheduled_at: {
      type: 'timestamptz',
    },
  });

  pgm.dropConstraint('contents', 'contents_status_check');
  pgm.addConstraint(
    'contents',
    'contents_status_check',
    `CHECK (status IN ('draft', 'in_review', 'scheduled', 'published', 'corrected', 'deleted', 'firewall'))`,
  );

  pgm.createTable('revisions', {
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

    body_snapshot: {
      type: 'text',
      notNull: true,
    },

    editor_id: {
      type: 'uuid',
      notNull: true,
      references: 'users(id)',
    },

    created_at: {
      type: 'timestamptz',
      notNull: true,
      default: pgm.func('NOW()'),
    },
  });

  pgm.createIndex('revisions', ['content_id', 'created_at']);

  pgm.createIndex('contents', ['scheduled_at'], {
    name: 'contents_scheduled_at_idx',
    where: `status = 'scheduled'`,
  });
};

exports.down = (pgm) => {
  pgm.dropIndex('contents', ['scheduled_at'], { name: 'contents_scheduled_at_idx' });
  pgm.dropTable('revisions');

  pgm.dropConstraint('contents', 'contents_status_check');
  pgm.addConstraint(
    'contents',
    'contents_status_check',
    `CHECK (status IN ('draft', 'published', 'deleted', 'firewall'))`,
  );

  pgm.dropColumns('contents', ['scheduled_at']);
};
