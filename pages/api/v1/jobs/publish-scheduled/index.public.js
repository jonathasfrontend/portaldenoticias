import { createRouter } from 'next-connect';

import { assertCronSecret } from 'infra/jobs.js';
import { revalidateContentPaths } from 'infra/revalidation.js';
import cacheControl from 'models/cache-control';
import controller from 'models/controller.js';
import editorial from 'models/editorial.js';
import user from 'models/user.js';

export default createRouter()
  .use(controller.injectRequestMetadata)
  .use(controller.logRequest)
  .use(cacheControl.noCache)
  .get(getHandler)
  .post(getHandler)
  .handler(controller.handlerOptions);

async function getHandler(request, response) {
  assertCronSecret(request);

  const publishedContents = await editorial.publishScheduled();

  // Matérias que acabaram de sair do agendado entram na CDN na hora, com o
  // mesmo hook do PATCH/POST (P1.4). Falha de revalidação não derruba o job.
  for (const publishedContent of publishedContents) {
    if (publishedContent.slug) {
      const ownerFound = await user.findOneById(publishedContent.owner_id);

      await revalidateContentPaths(response, {
        owner_username: ownerFound?.username,
        slug: publishedContent.slug,
      });
    }
  }

  return response.status(200).json({ published: publishedContents.map((row) => row.id) });
}
