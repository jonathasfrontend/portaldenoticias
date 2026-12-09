import { useEffect, useState } from 'react';
import useSWR from 'swr';

import {
  AdBanner,
  Box,
  EditorialBadge,
  EmptyState,
  Link,
  Pagination,
  PastTime,
  TabCoinBalanceTooltip,
  Text,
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

  return (
    <>
      {list.length > 0 ? (
        <Box
          as="ol"
          sx={{
            display: 'grid',
            gap: '0.5rem',
            gridTemplateColumns: 'min-content minmax(0, 1fr)',
            padding: 0,
            margin: 0,
          }}
          key={`content-list-${listNumberStart}`}
          start={listNumberStart}>
          <RenderItems />

          <EndOfRelevant pagination={pagination} paginationBasePath={paginationBasePath} />
        </Box>
      ) : (
        <EmptyState title="Nenhum conteúdo encontrado" {...emptyStateProps} />
      )}

      {list.length > 0 && pagination ? <Pagination {...pagination} basePath={paginationBasePath} /> : null}
    </>
  );

  function RenderItems() {
    return list.map((contentObject, index) => {
      const adForPosition = adsByPosition.get(index + 1);

      return (
        <RenderItem key={contentObject.id} contentObject={contentObject} abTitlePercent={abTitlePercent}>
          {adForPosition && (
            <Box as="li" sx={{ display: 'block', gridColumnStart: 2, '::marker': 'none' }}>
              <AdBanner ad={adForPosition} />
            </Box>
          )}
        </RenderItem>
      );
    });
  }
}

function ChildrenDeepCountText({ count }) {
  return count > 1 ? `${count} comentários` : `${count} comentário`;
}

function TabCoinsText({ count }) {
  return count > 1 || count < -1 ? `${count} tabcoins` : `${count} tabcoin`;
}

function RenderItem({ contentObject, abTitlePercent, children: adsAfterItem }) {
      return (
        <>
          <Box
            as="li"
            sx={{
              display: 'contents',
              ':before': {
                content: 'counter(list-item) "."',
                counterIncrement: 'list-item',
                fontWeight: 'semibold',
                width: 'min-content',
                marginLeft: 'auto',
              },
            }}>
            <Box as="article">
              <Box
                sx={{
                  display: 'flex',
                  flexWrap: 'wrap',
                  alignItems: 'baseline',
                  gap: 2,
                  overflow: 'auto',
                  fontWeight: 'semibold',
                  fontSize: 2,
                  '> a': {
                    ':link': {
                      color: 'fg.default',
                    },
                    ':visited': {
                      color: 'fg.subtle',
                    },
                  },
                }}>
                {!contentObject.parent_id && <EditorialBadge kind={contentObject.kind} />}
                {contentObject.parent_id ? (
                  <Link
                    sx={{ wordWrap: 'break-word', fontStyle: 'italic', fontWeight: 'normal' }}
                    href={`/${contentObject.owner_username}/${contentObject.slug}`}>
                    <CommentIcon verticalAlign="middle" size="small" />
                    {` "${contentObject.body}"`}
                  </Link>
                ) : (
                  <ContentTitleLink contentObject={contentObject} abTitlePercent={abTitlePercent} />
                )}
              </Box>
              {!contentObject.parent_id && contentObject.summary && (
                <Text sx={{ mt: 1, mb: 1, color: 'fg.muted', wordBreak: 'break-word' }}>{contentObject.summary}</Text>
              )}
              <Box
                sx={{
                  display: 'grid',
                  gap: 1,
                  gridTemplateColumns:
                    'max-content max-content max-content max-content minmax(20px, max-content) max-content max-content',
                  fontSize: 0,
                  whiteSpace: 'nowrap',
                  color: 'neutral.emphasis',
                }}>
                {contentObject.type === 'ad' ? (
                  <Text sx={{ color: 'success.fg' }}>Publicidade</Text>
                ) : (
                  <TabCoinBalanceTooltip
                    direction="ne"
                    credit={contentObject.tabcoins_credit}
                    debit={contentObject.tabcoins_debit}>
                    <TabCoinsText count={contentObject.tabcoins} />
                  </TabCoinBalanceTooltip>
                )}
                {' · '}
                <Text>
                  <ChildrenDeepCountText count={contentObject.children_deep_count} />
                </Text>
                {' · '}
                <Tooltip text={`Autor: ${contentObject.owner_username}`}>
                  <Text as="address" sx={{ fontStyle: 'normal', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                    <Link sx={{ color: 'neutral.emphasis' }} href={`/${contentObject.owner_username}`}>
                      {contentObject.owner_username}
                    </Link>
                  </Text>
                </Tooltip>
                {' · '}
                <Text>
                  <PastTime direction="nw" date={contentObject.published_at} />
                </Text>
              </Box>
            </Box>
          </Box>
          {adsAfterItem}
        </>
      );
}

function ContentTitleLink({ contentObject, abTitlePercent }) {
  const [title, setTitle] = useState(contentObject.title);

  useEffect(() => {
    setTitle(contentObject.title);

    if (!abTitlePercent || !contentObject.variant) {
      return;
    }

    const picked = titleVariant.getTitle({
      contentId: contentObject.id,
      controlTitle: contentObject.title,
      variantTitle: contentObject.variant,
      userAgent: window.navigator?.userAgent,
      percent: abTitlePercent,
    });

    setTitle(picked.title);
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
    <Link sx={{ wordWrap: 'break-word' }} href={`/${contentObject.owner_username}/${contentObject.slug}`} onClick={handleClick}>
      {title}
    </Link>
  );
}

function EndOfRelevant({ pagination, paginationBasePath }) {
  if (paginationBasePath == '/pagina' && !pagination.nextPage) {
    return (
      <Box key="end-of-relevant" sx={{ gridColumnStart: 2 }}>
        <Link sx={{ wordWrap: 'break-word' }} href={'/recentes/pagina/1'}>
          <Box
            sx={{
              overflow: 'auto',
              fontWeight: 'semibold',
              fontSize: 2,
            }}>
            Fim dos conteúdos relevantes mais atuais
          </Box>
          <Box sx={{ fontSize: 0 }}>Veja todos os conteúdos que já foram publicados na seção Recentes.</Box>
        </Link>
      </Box>
    );
  }

  return null;
}
