import snakeize from 'snakeize';

import logger from 'infra/logger.js';

// Revalidação on-demand (Fase 3, Item 2): após publicar/corrigir uma matéria
// raiz, o cache HTML dela, da home e da lista de recentes é regenerado na
// hora, sem esperar o `revalidate: 300` (matéria) / `revalidate: 60`
// (listagens) do ISR.
async function revalidateContentPaths(response, contentFound) {
  const paths = ['/', '/recentes/pagina/1'];

  if (contentFound?.owner_username && contentFound?.slug) {
    paths.push(`/${contentFound.owner_username}/${contentFound.slug}`);
  }

  for (const path of paths) {
    try {
      await response.revalidate(path);
    } catch (error) {
      // Falha de revalidação não pode derrubar a resposta da API: o ISR
      // regenera em até 5 minutos de qualquer forma.
      logger.warn(
        snakeize({
          message: `Falha ao revalidar "${path}".`,
          error_message: error?.message,
        }),
      );
    }
  }
}

export default Object.freeze({ revalidateContentPaths });
export { revalidateContentPaths };
