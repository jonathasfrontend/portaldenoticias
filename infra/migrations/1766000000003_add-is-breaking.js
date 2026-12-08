exports.up = (pgm) => {
  pgm.addColumns('contents', {
    is_breaking: {
      type: 'boolean',
      notNull: true,
      default: false,
    },
  });

  pgm.createIndex('contents', ['is_breaking'], {
    name: 'contents_is_breaking_idx',
    where: `is_breaking = true AND status = 'published'`,
  });
};

exports.down = (pgm) => {
  pgm.dropIndex('contents', ['is_breaking'], { name: 'contents_is_breaking_idx' });
  pgm.dropColumns('contents', ['is_breaking']);
};
