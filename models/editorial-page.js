import { ValidationError } from 'errors';
import authorization from 'models/authorization.js';
import content from 'models/content.js';
import section from 'models/section.js';
import tag from 'models/tag.js';
import user from 'models/user.js';
import validator from 'models/validator.js';

const EDITORIAL_PAGE_SIZE = 30;

// Editorias e tags compartilham o mesmo contrato de listagem: entidade pelo
// slug, matérias publicadas (content + news), saída filtrada para anônimo e
// paginação. Slug malformado (ex.: `/editoria/foo_bar`) é `ValidationError`
// no model — aqui vira "não encontrado" em vez de 500. A validação do slug
// fica dentro do `try` porque é ela que lança para slug malformado.
async function findEditorialPage({ entityType, slug, page }) {
  const model = entityType === 'tag' ? tag : section;

  let cleanValues;
  let entityFound;

  try {
    cleanValues = validator(
      { slug, page },
      {
        slug: 'required',
        page: 'optional',
      },
    );

    entityFound = await model.findOneBySlug(cleanValues.slug);
  } catch (error) {
    if (error instanceof ValidationError) {
      return null;
    }

    throw error;
  }

  if (!entityFound) {
    return null;
  }

  const results = await content.findWithStrategy({
    strategy: 'new',
    where: {
      ...(entityType === 'tag' ? { tag_id: entityFound.id } : { section_id: entityFound.id }),
      parent_id: null,
      status: ['published', 'corrected'],
      type: ['content', 'news'],
    },
    attributes: {
      exclude: ['body'],
    },
    page: cleanValues.page ?? 1,
    per_page: EDITORIAL_PAGE_SIZE,
  });

  const contentListFound = authorization.filterOutput(user.createAnonymous(), 'read:content:list', results.rows);

  return {
    entityFound: JSON.parse(JSON.stringify(entityFound)),
    contentListFound: JSON.parse(JSON.stringify(contentListFound)),
    pagination: results.pagination,
  };
}

export default Object.freeze({
  findEditorialPage,
});
