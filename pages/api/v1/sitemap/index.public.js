import { createRouter } from 'next-connect';

import webserver from 'infra/webserver.js';
import cacheControl from 'models/cache-control';
import controller from 'models/controller.js';
import sitemap from 'models/sitemap.js';

export default createRouter()
  .use(controller.injectRequestMetadata)
  .use(controller.logRequest)
  .get(cacheControl.swrMaxAge(60), getHandler)
  .handler(controller.handlerOptions);

async function getHandler(request, response) {
  const contents = await sitemap.findPublishedContents();

  const urls = contents
    .map((content) => {
      const location = `${webserver.host}/${content.owner_username}/${content.slug}`;

      return [
        '  <url>',
        `    <loc>${location}</loc>`,
        `    <lastmod>${new Date(content.lastmod).toISOString()}</lastmod>`,
        '  </url>',
      ].join('\n');
    })
    .join('\n');

  const xml = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
    urls,
    '</urlset>',
  ].join('\n');

  response.setHeader('Content-Type', 'application/xml; charset=utf-8');

  return response.status(200).send(xml);
}
