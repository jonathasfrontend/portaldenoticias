// P2.2 / MISS-008 (live blog): marca matérias `news` que renderizam o feed
// de cobertura ao vivo na página. Aditiva: booleana com default falso, sem
// backfill necessário — nenhuma matéria existente é live.
exports.up = (pgm) => {
  pgm.addColumn('contents', {
    is_live: { type: 'boolean', notNull: true, default: false },
  });
};

exports.down = (pgm) => {
  pgm.dropColumn('contents', 'is_live');
};
