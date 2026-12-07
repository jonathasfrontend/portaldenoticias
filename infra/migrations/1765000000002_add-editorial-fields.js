exports.up = (pgm) => {
  pgm.addColumns('contents', {
    hero_image_url: {
      type: 'text',
    },
    hero_image_alt: {
      type: 'text',
    },
    caption: {
      type: 'text',
    },
    credit: {
      type: 'text',
    },
    subtitle: {
      type: 'text',
    },
    summary: {
      type: 'text',
    },
  });

  pgm.addConstraint('contents', 'contents_hero_image_alt_required', {
    check: 'hero_image_url IS NULL OR hero_image_alt IS NOT NULL',
  });
};

exports.down = (pgm) => {
  pgm.dropConstraint('contents', 'contents_hero_image_alt_required');
  pgm.dropColumns('contents', ['hero_image_url', 'hero_image_alt', 'caption', 'credit', 'subtitle', 'summary']);
};
