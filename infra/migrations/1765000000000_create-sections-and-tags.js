exports.up = (pgm) => {
  pgm.createTable('sections', {
    id: {
      type: 'uuid',
      default: pgm.func('gen_random_uuid()'),
      notNull: true,
      primaryKey: true,
    },

    slug: {
      type: 'text',
      notNull: true,
      unique: true,
    },

    name: {
      type: 'text',
      notNull: true,
    },

    position: {
      type: 'integer',
      notNull: true,
      default: 0,
    },

    parent_id: {
      type: 'uuid',
      references: 'sections(id)',
      onDelete: 'SET NULL',
    },

    created_at: {
      type: 'timestamptz',
      notNull: true,
      default: pgm.func("(now() at time zone 'utc')"),
    },
  });

  pgm.createIndex('sections', ['position', 'name']);

  pgm.createTable('tags', {
    id: {
      type: 'uuid',
      default: pgm.func('gen_random_uuid()'),
      notNull: true,
      primaryKey: true,
    },

    slug: {
      type: 'text',
      notNull: true,
      unique: true,
    },

    name: {
      type: 'text',
      notNull: true,
    },
  });

  pgm.createTable('content_tags', {
    content_id: {
      type: 'uuid',
      notNull: true,
      references: 'contents(id)',
      onDelete: 'CASCADE',
      primaryKey: true,
    },

    tag_id: {
      type: 'uuid',
      notNull: true,
      references: 'tags(id)',
      onDelete: 'CASCADE',
      primaryKey: true,
    },
  });

  pgm.createIndex('content_tags', 'tag_id');

  pgm.addColumns('contents', {
    section_id: {
      type: 'uuid',
      references: 'sections(id)',
      onDelete: 'SET NULL',
    },
  });

  pgm.createIndex('contents', 'section_id');
};

exports.down = (pgm) => {
  pgm.dropIndex('contents', 'section_id');
  pgm.dropColumns('contents', ['section_id']);
  pgm.dropTable('content_tags');
  pgm.dropTable('tags');
  pgm.dropTable('sections');
};
