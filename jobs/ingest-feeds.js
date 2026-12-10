import snakeize from 'snakeize';

import logger from 'infra/logger.js';
import feedParser from 'models/feed-parser.js';
import ingestedItem from 'models/ingested-item.js';
import sourceFeed from 'models/source-feed.js';

// Fase 3, Item 3 — ingestão de fontes. Roda na fila pg-boss a cada 15 min.
// Regras do TRD: só `title` + link + resumo (nunca texto integral); dedupe
// por hash da URL canônica; feed `enabled=false` não é buscado; item de
// fonte sem `license` não é inserido; link de origem sempre presente.
const FETCH_TIMEOUT_MS = 15_000;
const USER_AGENT = 'TabNewsIngestion/1.0 (+bot; atribuição obrigatória)';

async function ingestFeeds() {
  const feeds = await sourceFeed.findAllEnabled();
  const summary = { feeds: feeds.length, fetched: 0, ingested: 0, duplicated: 0, failed: 0 };

  for (const feed of feeds) {
    try {
      const response = await fetch(feed.url, {
        headers: { 'User-Agent': USER_AGENT },
        signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
        redirect: 'follow',
      });

      if (!response.ok) {
        summary.failed += 1;
        logger.warn(
          snakeize({
            message: 'Feed respondeu com status não-ok.',
            feed_url: feed.url,
            status_code: response.status,
          }),
        );
        continue;
      }

      const xml = await response.text();
      const parsedItems = feedParser.parseFeed(xml);

      if (!parsedItems) {
        summary.failed += 1;
        logger.warn(
          snakeize({
            message: 'Feed não é RSS nem Atom reconhecível.',
            feed_url: feed.url,
          }),
        );
        continue;
      }

      for (const parsedItem of parsedItems) {
        const { duplicated } = await ingestedItem.insertIfNew({
          source_feed_id: feed.id,
          hash: ingestedItem.hashUrl(parsedItem.link),
          url: parsedItem.link,
          title: parsedItem.title,
          external_id: parsedItem.externalId,
        });

        if (duplicated) {
          summary.duplicated += 1;
        } else {
          summary.ingested += 1;
        }
      }

      await sourceFeed.touchLastFetched(feed.id);
      summary.fetched += 1;
    } catch (error) {
      // Falha de 1 feed não derruba os demais (critério de aceite do Item 1).
      summary.failed += 1;
      logger.error(
        snakeize({
          message: 'Falha ao ingerir feed.',
          feed_url: feed.url,
          error_message: error?.message,
        }),
      );
    }
  }

  return summary;
}

export default ingestFeeds;
