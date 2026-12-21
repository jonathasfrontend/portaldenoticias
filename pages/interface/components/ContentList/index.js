import { useMemo } from 'react';
import useSWR from 'swr';

import {
  AdBanner,
  EditorialBadge,
  EmptyState,
  Link,
  Pagination,
  PastTime,
  TabCoinBalanceTooltip,
  Tooltip,
} from '@/TabNewsUI';
import { CommentIcon } from '@/TabNewsUI/icons';
import titleVariant from 'models/title-variant.js';

const DEFAULT_AD_FREQUENCY = 5;

export default function ContentList({
  ad,
  ads,
  contentList: list,
  pagination,
  paginationBasePath,
  emptyStateProps,
  adFrequency = DEFAULT_AD_FREQUENCY,
}) {
  const listNumberStart = pagination ? pagination.perPage * (pagination.currentPage - 1) + 1 : 1;
  void listNumberStart;

  const adsToShow = (ads ?? (ad ? [ad] : [])).filter(Boolean);

  // O teste A/B só entra em ação quando algum item tem título alternativo.
  // A flag `AB_TITLE_PERCENT` fica no servidor e é lida por este endpoint.
  const hasVariant = list.some((content) => content && !content.parent_id && content.variant);

  const { data: configuration } = useSWR(hasVariant ? '/api/v1/configuration' : null, {
    revalidateOnFocus: false,
    revalidateIfStale: false,
  });

  const abTitlePercent = configuration?.body?.ab_title_percent ?? 0;

  // Anúncios respeitam a frequência: 1 a cada `adFrequency` itens orgânicos.
  const adsByPosition = new Map();

  adsToShow.forEach((adFound, index) => {
    const position = (index + 1) * adFrequency;

    if (position <= list.length) {
      adsByPosition.set(position, adFound);
    }
  });

  if (list.length === 0) {
    return <EmptyState title="Nenhum conteúdo encontrado" {...emptyStateProps} />;
  }

  return (
    <>
      <ol className="space-y-6">
        {list.map((contentObject, index) => {
          const adForPosition = adsByPosition.get(index + 1);

          return (
            <RenderItem key={contentObject.id} contentObject={contentObject} abTitlePercent={abTitlePercent}>
              {adForPosition ? (
                <li className="list-none pt-6" style={{ listStyle: 'none' }}>
                  <AdBanner ad={adForPosition} />
                </li>
              ) : null}
            </RenderItem>
          );
        })}

        <EndOfRelevant pagination={pagination} paginationBasePath={paginationBasePath} />
      </ol>

      {pagination ? <Pagination {...pagination} basePath={paginationBasePath} /> : null}
    </>
  );
}

function ChildrenDeepCountText({ count }) {
  return count > 1 ? `${count} comentários` : `${count} comentário`;
}

function TabCoinsText({ count }) {
  return count > 1 || count < -1 ? `${count} tabcoins` : `${count} tabcoin`;
}

function RenderItem({ contentObject, abTitlePercent, children: adsAfterItem }) {
  const isComment = !!contentObject.parent_id;

  return (
    <>
      <li className="border-b border-border pb-6 last:border-b-0 last:pb-0">
        <article className="group grid grid-cols-[minmax(0,1fr)_auto] gap-4">
          <div className="min-w-0">
            <div className="flex flex-wrap items-baseline gap-2">
              {!isComment ? <EditorialBadge kind={contentObject.kind} /> : null}
              {isComment ? (
                <Link
                  className="break-words font-normal italic text-foreground hover:text-primary"
                  href={`/${contentObject.owner_username}/${contentObject.slug}`}>
                  <CommentIcon className="mr-1 inline align-middle" size={14} />
                  {` "${contentObject.body}"`}
                </Link>
              ) : (
                <ContentTitleLink contentObject={contentObject} abTitlePercent={abTitlePercent} />
              )}
            </div>

            {!isComment && contentObject.summary ? (
              <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{contentObject.summary}</p>
            ) : null}

            <div className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground">
              {contentObject.type === 'ad' ? (
                <span className="font-medium text-primary">Publicidade</span>
              ) : (
                <TabCoinBalanceTooltip
                  direction="ne"
                  credit={contentObject.tabcoins_credit}
                  debit={contentObject.tabcoins_debit}>
                  <span>
                    <TabCoinsText count={contentObject.tabcoins} />
                  </span>
                </TabCoinBalanceTooltip>
              )}
              <span aria-hidden="true">·</span>
              <span>
                <ChildrenDeepCountText count={contentObject.children_deep_count} />
              </span>
              <span aria-hidden="true">·</span>
              <Tooltip text={`Autor: ${contentObject.owner_username}`}>
                <address className="not-italic">
                  <Link
                    className="text-muted-foreground hover:text-foreground"
                    href={`/${contentObject.owner_username}`}>
                    {contentObject.owner_username}
                  </Link>
                </address>
              </Tooltip>
              <span aria-hidden="true">·</span>
              <span>
                <PastTime direction="nw" date={contentObject.published_at} />
              </span>
            </div>
          </div>
        </article>
      </li>
      {adsAfterItem}
    </>
  );
}

function ContentTitleLink({ contentObject, abTitlePercent }) {
  // Valor derivado: sem useState/useEffect, o título correto está no primeiro
  // render (PERF-006). Com percent 0 o controle é mantido e nada troca.
  const picked = useMemo(() => {
    if (!abTitlePercent || !contentObject.variant) {
      return { title: contentObject.title, variant: 'A' };
    }

    return titleVariant.getTitle({
      contentId: contentObject.id,
      controlTitle: contentObject.title,
      variantTitle: contentObject.variant,
      userAgent: typeof window === 'undefined' ? undefined : window.navigator?.userAgent,
      percent: abTitlePercent,
    });
  }, [abTitlePercent, contentObject.id, contentObject.title, contentObject.variant]);

  function handleClick() {
    if (!abTitlePercent) return;

    const variant = titleVariant.pickVariant({
      contentId: contentObject.id,
      userAgent: window.navigator?.userAgent,
      percent: abTitlePercent,
    });

    window.umami?.track?.('ab-title-click', {
      variant,
      content_id: contentObject.id,
    });
  }

  return (
    <Link
      className="break-words font-display text-2xl leading-snug text-foreground group-hover:text-primary hover:text-primary"
      href={`/${contentObject.owner_username}/${contentObject.slug}`}
      onClick={handleClick}>
      {picked.title}
    </Link>
  );
}

function EndOfRelevant({ pagination, paginationBasePath }) {
  if (paginationBasePath == '/pagina' && !pagination?.nextPage) {
    return (
      <li className="list-none border-b-0 pb-0" style={{ listStyle: 'none' }}>
        <Link className="block" href={'/recentes/pagina/1'}>
          <div className="font-semibold text-foreground">Fim dos conteúdos relevantes mais atuais</div>
          <div className="mt-1 text-sm text-muted-foreground">
            Veja todos os conteúdos que já foram publicados na seção Recentes.
          </div>
        </Link>
      </li>
    );
  }

  return null;
}
