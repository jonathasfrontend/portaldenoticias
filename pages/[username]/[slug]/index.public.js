import { truncate } from '@tabnews/helpers';
import dynamic from 'next/dynamic';
import { useRouter } from 'next/router';
import { getStaticPropsRevalidate } from 'next-swr';
import { useEffect, useState } from 'react';
import useSWR from 'swr';

import {
  AdBanner,
  Content,
  CorrectionBlock,
  CorrectionForm,
  DefaultLayout,
  Link,
  LiveBlogFeed,
  RelatedContent,
  TabCoinButtons,
  Tooltip,
} from '@/TabNewsUI';
import { CommentDiscussionIcon, CommentIcon, UnfoldIcon } from '@/TabNewsUI/icons';
import { NotFoundError, ValidationError } from 'errors';
import webserver from 'infra/webserver.js';
import authorization from 'models/authorization.js';
import content from 'models/content.js';
import correction from 'models/correction.js';
import paywall from 'models/paywall.js';
import removeMarkdown from 'models/remove-markdown.js';
import section from 'models/section.js';
import user from 'models/user.js';
import { useCollapse } from 'pages/interface';
import relatedQueries from 'queries/relatedQueries.js';

// Efeito puramente pós-hidratação (só aparece após publicação, via localStorage):
// mantém react-confetti fora do chunk compartilhado do _app.
const Confetti = dynamic(() => import('@/Confetti'), { ssr: false });

export default function Post({
  contentFound,
  rootContentFound,
  parentContentFound,
  contentMetadata,
  corrections,
  relatedContent,
}) {
  const router = useRouter();
  const [childrenToShow, setChildrenToShow] = useState(108);
  const [showConfetti, setShowConfetti] = useState(false);

  const {
    data: { body: adsFound },
    isLoading: isLoadingAd,
  } = useSWR(
    `/api/v1/sponsored-beta?per_page=1&ignore_id=${contentFound.id}&owner_id=${contentFound.owner_id}&flexible=${contentFound.type === 'content'}`,
    {
      fallbackData: { body: [], headers: {} },
      revalidateOnFocus: false,
    },
  );

  useEffect(() => {
    setChildrenToShow(Math.ceil(window.innerHeight / 10));

    const justPublishedNewRootContent = localStorage.getItem('justPublishedNewRootContent');

    if (justPublishedNewRootContent) {
      setShowConfetti(true);
      localStorage.removeItem('justPublishedNewRootContent');
    }
  }, []);

  const hasSidebar = (!contentFound.parent_id && relatedContent?.length > 0) || !!adsFound?.[0];

  return (
    <>
      {showConfetti && <Confetti />}
      <DefaultLayout metadata={contentMetadata}>
        <nav aria-label="Breadcrumb" className="mb-4 text-sm text-muted-foreground">
          <Link href="/" className="hover:text-foreground">
            Início
          </Link>
          <span className="mx-2">/</span>
          <Link href={`/${contentFound.owner_username}`} className="hover:text-foreground">
            {contentFound.owner_username}
          </Link>
          {!contentFound.parent_id && contentFound.title ? (
            <>
              <span className="mx-2">/</span>
              <span className="text-foreground">{contentFound.title}</span>
            </>
          ) : null}
        </nav>

        <InReplyToLinks content={contentFound} parentContent={parentContentFound} rootContent={rootContentFound} />

        <div className={hasSidebar ? 'grid gap-8 lg:grid-cols-[minmax(0,1fr)_18rem]' : 'grid gap-8'}>
          <div className="min-w-0">
            <div className="flex w-full">
              <div className="flex flex-col items-center pr-2">
                <TabCoinButtons key={contentFound.id} content={contentFound} />
                <div className="min-h-2 h-full w-px border-l border-dotted border-border" />
              </div>

              <div className="mt-0 w-full min-w-0 overflow-auto pl-px">
                <Content key={contentFound.id} content={contentFound} mode="view" />
              </div>
            </div>

            {!contentFound.parent_id && (
              <CorrectionBlock
                corrections={corrections}
                publishedAt={contentFound.published_at}
                updatedAt={contentFound.updated_at}
              />
            )}

            {!contentFound.parent_id && ['draft', 'published', 'corrected'].includes(contentFound.status) && (
              <CorrectionForm
                content={contentFound}
                onCreated={() => {
                  // A rota de correções revalida os paths da matéria: o replace
                  // busca a versão revalidada e o bloco público atualiza.
                  router.replace(router.asPath);
                }}
              />
            )}

            {!contentFound.parent_id &&
              contentFound.is_live &&
              ['published', 'corrected'].includes(contentFound.status) && <LiveBlogFeed content={contentFound} />}
          </div>

          {hasSidebar ? (
            <aside className="min-w-0 space-y-4 lg:pt-2">
              {!contentFound.parent_id && <RelatedContent related={relatedContent} />}
              {adsFound?.[0] ? <AdBanner ad={adsFound[0]} isLoading={isLoadingAd} /> : null}
            </aside>
          ) : null}
        </div>

        {!hasSidebar && !contentFound.parent_id && <RelatedContent related={relatedContent} />}

        <div className="w-full">
          <div className="mt-8 mb-3 rounded-2xl border border-border p-5">
            <Content
              key={contentFound.id}
              content={{
                owner_id: contentFound.owner_id,
                owner_username: contentFound.owner_username,
                parent_id: contentFound.id,
                slug: contentFound.slug,
              }}
              rootContent={rootContentFound || contentFound}
              mode="compact"
            />
          </div>

          {!hasSidebar ? <AdBanner ad={adsFound[0]} isLoading={isLoadingAd} /> : null}

          <RenderChildrenTree
            key={contentFound.id}
            childrenDeepCount={contentFound.children_deep_count}
            childrenList={contentFound.children}
            pageRootOwnerId={contentFound.owner_id}
            renderIntent={childrenToShow}
            renderIncrement={Math.ceil(childrenToShow / 2)}
            rootContent={rootContentFound || contentFound}
          />
        </div>
      </DefaultLayout>
    </>
  );
}

function InReplyToLinks({ content, parentContent, rootContent }) {
  return (
    <>
      {/*          ↳ You are here
        [root]->[child]->[child]
      */}
      {content.parent_id && parentContent.id === rootContent.id && (
        <div className="mb-2 flex flex-row text-sm text-muted-foreground">
          <div className="px-2 text-center">
            <CommentIcon verticalAlign="middle" size="small" />
          </div>
          <div>
            Em resposta a{' '}
            {parentContent.status === 'published' && (
              <Link href={`/${parentContent.owner_username}/${parentContent.slug}`}>
                <strong>{parentContent.title}</strong>
              </Link>
            )}
            {parentContent.status !== 'published' && (
              <Tooltip text={`Este conteúdo está atualmente com status "${parentContent.status}"`} direction="s">
                <strong>[Não disponível]</strong>
              </Tooltip>
            )}
          </div>
        </div>
      )}

      {/*                   ↳ You are here
        [root]->[child]->[child]
      */}
      {content.parent_id && parentContent.id !== rootContent.id && (
        <div className="mb-2 flex flex-row text-sm text-muted-foreground">
          <div className="px-2 text-center">
            <CommentDiscussionIcon verticalAlign="middle" size="small" />
          </div>
          <div>
            Respondendo a{' '}
            {parentContent.status === 'published' && (
              <Link href={`/${parentContent.owner_username}/${parentContent.slug}`}>
                <strong>{`"${parentContent.body}"`}</strong>
              </Link>
            )}
            {parentContent.status !== 'published' && (
              <Tooltip text={`Este conteúdo está atualmente com status "${parentContent.status}"`} direction="s">
                <strong>[Não disponível]</strong>
              </Tooltip>
            )}
            {' dentro da publicação '}
            {rootContent.status === 'published' && (
              <Link href={`/${rootContent.owner_username}/${rootContent.slug}`}>
                <strong>{rootContent.title}</strong>
              </Link>
            )}
            {rootContent.status !== 'published' && (
              <Tooltip text={`Este conteúdo está atualmente com status "${rootContent.status}"`} direction="s">
                <strong>[Não disponível]</strong>
              </Tooltip>
            )}
          </div>
        </div>
      )}
    </>
  );
}

function RenderChildrenTree({ childrenList, pageRootOwnerId, renderIntent, renderIncrement, rootContent }) {
  const { childrenState, handleCollapse, handleExpand } = useCollapse({ childrenList, renderIntent, renderIncrement });

  return childrenState.map((child) => {
    const {
      children,
      children_deep_count,
      groupedCount,
      id,
      owner_id,
      owner_username,
      renderIntent,
      renderShowMore,
      slug,
      status,
    } = child;
    const isPublished = status === 'published';
    const labelShowMore = Math.min(groupedCount, renderIncrement) || '';
    const plural = labelShowMore != 1 ? 's' : '';
    const isPageRootOwner = pageRootOwnerId === owner_id;

    if (!renderIntent && !renderShowMore) return null;
    if (!isPublished && !children_deep_count) return null;

    return (
      <div className="mt-3 flex w-full break-words" key={id}>
        {renderIntent ? (
          <>
            <div className="mr-2 flex min-w-[28px] flex-col items-center">
              <TabCoinButtons content={child} />
              <Tooltip direction="ne" text={`Ocultar resposta${plural}`}>
                <button
                  type="button"
                  aria-label={`Ocultar resposta${plural}`}
                  onClick={() => handleCollapse(id)}
                  className="mx-[10%] mt-1 flex h-full min-h-6 w-4/5 cursor-pointer justify-center text-muted-foreground hover:text-destructive">
                  <span className="h-full w-px border-l border-dotted border-border hover:border-destructive" />
                </button>
              </Tooltip>
            </div>

            <div className="mt-2 flex w-full min-w-0 flex-col overflow-auto pl-px">
              {isPublished && <Content content={child} isPageRootOwner={isPageRootOwner} mode="view" />}

              <div className={isPublished ? 'mt-4 flex flex-1 items-end' : 'mt-0 flex flex-1 items-end'}>
                <Content
                  content={{ owner_id, owner_username, parent_id: id, slug }}
                  mode={isPublished ? 'compact' : 'deleted'}
                  rootContent={rootContent}
                  viewFrame={true}
                />
              </div>

              {children_deep_count > 0 && (
                <RenderChildrenTree
                  childrenDeepCount={children_deep_count}
                  childrenList={children}
                  pageRootOwnerId={pageRootOwnerId}
                  renderIntent={renderIntent - 1}
                  renderIncrement={renderIncrement}
                  rootContent={rootContent}
                />
              )}
            </div>
          </>
        ) : (
          <button
            type="button"
            onClick={() => handleExpand(id)}
            className="inline-flex items-center gap-2 text-sm font-medium text-primary hover:underline">
            <UnfoldIcon /> {`Ver mais ${labelShowMore} resposta${plural}`}
            {labelShowMore != groupedCount && ` (${groupedCount} ocultas)`}
          </button>
        )}
      </div>
    );
  });
}

export async function getStaticPaths() {
  const relevantResults = await content.findWithStrategy({
    strategy: 'relevant',
    where: {
      parent_id: null,
      status: 'published',
    },
    attributes: {
      exclude: ['body'],
    },
    page: 1,
    per_page: 100,
  });

  const paths = relevantResults.rows.map((content) => {
    return {
      params: {
        username: content.owner_username,
        slug: content.slug,
      },
    };
  });

  return {
    paths,
    fallback: 'blocking',
  };
}

export const getStaticProps = getStaticPropsRevalidate(async (context) => {
  const userTryingToGet = user.createAnonymous();

  let contentTreeFound;

  try {
    contentTreeFound = await content.findTree({
      where: {
        owner_username: context.params.username,
        slug: context.params.slug,
      },
    });

    if (!contentTreeFound?.length) {
      throw new NotFoundError({
        message: `O conteúdo informado não foi encontrado no sistema.`,
        action: 'Verifique se o "slug" está digitado corretamente.',
        stack: new Error().stack,
        errorLocationCode: 'PAGES:USERNAME:SLUG:GET_STATIC_PROPS:SLUG_NOT_FOUND',
        key: 'slug',
      });
    }
  } catch (error) {
    if (error instanceof ValidationError) {
      return {
        notFound: true,
      };
    }

    if (error instanceof NotFoundError) {
      return {
        notFound: true,
        revalidate: 1,
      };
    }

    throw error;
  }

  const secureContentTree = authorization.filterOutput(userTryingToGet, 'read:content:list', contentTreeFound);

  const secureContentFound = secureContentTree[0];

  const oneLineBody = removeMarkdown(secureContentFound.body, { maxLength: 190 });

  let corrections = [];

  // Apenas conteúdos raiz exibem correções (parent_id null === raiz; o `path`
  // do banco só contém ancestrais e é vazio para raiz).
  if (!secureContentFound.parent_id) {
    corrections = await correction.findAllByContentId(secureContentFound.id);
  }

  const lastCorrection = corrections.at(-1);
  const modifiedTime =
    lastCorrection && new Date(lastCorrection.created_at) > new Date(secureContentFound.updated_at)
      ? lastCorrection.created_at
      : secureContentFound.updated_at;

  const sectionFound = secureContentFound.section_id ? await section.findOneById(secureContentFound.section_id) : null;

  let relatedContent = [];

  if (!secureContentFound.parent_id && ['published', 'corrected'].includes(secureContentFound.status)) {
    const relatedFound = await relatedQueries.findRelated(secureContentFound.id);
    relatedContent = authorization.filterOutput(userTryingToGet, 'read:content:list', relatedFound);
  }

  const contentMetadata = {
    title: `${secureContentFound.title ?? truncate(oneLineBody, 80)} · ${secureContentFound.owner_username}`,
    headline: secureContentFound.title ?? truncate(oneLineBody, 80),
    image: `${webserver.host}/api/v1/contents/${secureContentFound.owner_username}/${secureContentFound.slug}/thumbnail`,
    image_alt: secureContentFound.hero_image_alt ?? secureContentFound.title ?? secureContentFound.owner_username,
    url: `${webserver.host}/${secureContentFound.owner_username}/${secureContentFound.slug}`,
    description: secureContentFound.summary ?? oneLineBody,
    published_time: secureContentFound.published_at,
    modified_time: modifiedTime,
    author: secureContentFound.owner_username,
    section: sectionFound?.slug,
    isReply: Boolean(secureContentFound.parent_id),
    type: 'article',
    canonical: secureContentFound.parent_id
      ? undefined
      : `${webserver.host}/${secureContentFound.owner_username}/${secureContentFound.slug}`,
    noIndex: secureContentFound.type === 'ad',
    isAccessibleForFree: !paywall.isPremiumContent(secureContentFound),
  };

  let secureRootContentFound = null;
  let secureParentContentFound = null;

  if (contentTreeFound[0].path.length > 1) {
    const rootContentFound = await content.findOne({
      where: {
        id: contentTreeFound[0].path[0],
      },
      attributes: { exclude: ['body'] },
    });

    secureRootContentFound = authorization.filterOutput(userTryingToGet, 'read:content', rootContentFound);

    const parentContentFound = await content.findOne({
      where: {
        id: secureContentFound.parent_id,
      },
    });

    parentContentFound.body = removeMarkdown(parentContentFound.body, { maxLength: 50 });
    secureParentContentFound = authorization.filterOutput(userTryingToGet, 'read:content', parentContentFound);
  }

  if (contentTreeFound[0].path.length === 1) {
    const parentContentFound = await content.findOne({
      where: {
        id: secureContentFound.parent_id,
      },
      attributes: { exclude: ['body'] },
    });

    secureParentContentFound = authorization.filterOutput(userTryingToGet, 'read:content', parentContentFound);

    secureRootContentFound = { id: secureParentContentFound.id, title: secureParentContentFound.title };
  }

  return {
    props: {
      contentFound: JSON.parse(JSON.stringify(secureContentFound)),
      rootContentFound: JSON.parse(JSON.stringify(secureRootContentFound)),
      parentContentFound: JSON.parse(JSON.stringify(secureParentContentFound)),
      contentMetadata: JSON.parse(JSON.stringify(contentMetadata)),
      corrections: JSON.parse(JSON.stringify(corrections)),
      relatedContent: JSON.parse(JSON.stringify(relatedContent)),
    },
    revalidate: 300,
    swr: { revalidateOnFocus: false },
  };
});
