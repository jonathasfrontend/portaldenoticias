import webserver from 'infra/webserver';
import ad from 'models/advertisement';
import authorization from 'models/authorization.js';
import content from 'models/content.js';
import user from 'models/user.js';
import validator from 'models/validator.js';

/**
 * Fábrica de `getStaticProps` compartilhada pelas páginas de listagem
 * (capa "Relevantes" e abas "Recentes"): validação de paginação, busca
 * com estratégia, redirect de página vazia, `filterOutput` e anúncio.
 *
 * - `adCount: 0` pula a busca de anúncio (nenhum prop de anúncio).
 * - `adProp: 'adFound'` (padrão) expõe um único anúncio (`[0] ?? null`);
 *   qualquer outro valor expõe o array inteiro (ex.: `'adsFound'`).
 * - `transformContentList` roda após `filterOutput` e pode mutar a lista
 *   no lugar (estilo dos loops originais) ou retornar uma nova lista.
 */
export function getRecentStaticProps({
  strategy,
  where,
  attributes,
  basePath,
  revalidate,
  adCount = 1,
  adProp = 'adFound',
  transformContentList,
  redirectRevalidate = { near: 1, far: 10 },
}) {
  return async function getStaticProps(context) {
    const userTryingToGet = user.createAnonymous();

    context.params = context.params ? context.params : {};

    try {
      context.params = validator(context.params, {
        page: 'optional',
        per_page: 'optional',
      });
    } catch (error) {
      return {
        notFound: true,
      };
    }

    const results = await content.findWithStrategy({
      strategy,
      where,
      ...(attributes ? { attributes } : {}),
      page: context.params.page,
      per_page: context.params.per_page,
    });

    const contentListFound = results.rows;

    if (contentListFound.length === 0 && context.params.page !== 1 && !webserver.isBuildTime) {
      const lastValidPage = `${basePath}/${results.pagination.lastPage || 1}`;
      const redirectRevalidateValue =
        context.params.page > results.pagination.lastPage + 1 ? redirectRevalidate.far : redirectRevalidate.near;

      return {
        redirect: {
          destination: lastValidPage,
        },
        revalidate: redirectRevalidateValue,
      };
    }

    const secureContentListFound = authorization.filterOutput(userTryingToGet, 'read:content:list', contentListFound);

    const props = {
      contentListFound: transformContentList
        ? (transformContentList(secureContentListFound) ?? secureContentListFound)
        : secureContentListFound,
      pagination: results.pagination,
    };

    if (adCount > 0) {
      const adsFound = await ad.getRandom(adCount);
      const secureAdValues = authorization.filterOutput(userTryingToGet, 'read:ad:list', adsFound);

      props[adProp] = adProp === 'adFound' ? (secureAdValues[0] ?? null) : secureAdValues;
    }

    return {
      props,

      // TODO: instead of `revalidate`, understand how to use this:
      // https://nextjs.org/docs/basic-features/data-fetching/incremental-static-regeneration#using-on-demand-revalidation
      revalidate,
    };
  };
}
