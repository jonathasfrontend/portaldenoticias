exports.up = (pgm) => {
  pgm.addColumns('contents', {
    // URL externa de vídeo/podcast embutido (YouTube, Vimeo ou áudio).
    // Não hospedamos mídia: o player aponta para o provedor.
    embed_url: {
      type: 'text',
    },

    // Título alternativo do teste A/B (item 7). `NULL` desliga o teste
    // para aquele conteúdo; a flag `AB_TITLE_PERCENT` controla o corte.
    variant: {
      type: 'text',
    },
  });
};

exports.down = (pgm) => {
  pgm.dropColumns('contents', ['embed_url', 'variant']);
};
