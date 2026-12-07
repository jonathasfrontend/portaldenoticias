exports.up = (pgm) => {
  pgm.sql(`ALTER TYPE content_types_enum ADD VALUE IF NOT EXISTS 'news';`);

  pgm.addColumns('contents', {
    kind: {
      type: 'text',
      check: `kind IN ('news', 'analysis', 'opinion', 'tutorial')`,
    },
  });
};

exports.down = (pgm) => {
  pgm.dropColumns('contents', ['kind']);
};
