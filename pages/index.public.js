import { getStaticPropsRevalidate } from 'next-swr';

import { AdBanner, ContentList, DefaultLayout, HeroCard } from '@/TabNewsUI';
import webserver from 'infra/webserver.js';
import content from 'models/content.js';
import homeSlot from 'models/home-slot.js';

export default function Home({ heroContent, highlights, ranking }) {
  const showHero = !!heroContent?.id;

  return (
    <DefaultLayout
      containerWidth="large"
      metadata={{
        title: 'TabNews: notícias e análises de tecnologia',
        description: 'Reportagens, análises e discussões sobre tecnologia, programação e o mundo do trabalho.',
        canonical: '/',
        image: `${webserver.host}/default-image-share.png`,
        image_alt: 'TabNews',
      }}>
      {/* O plantão é renderizado pela `BreakingBar` do DefaultLayout (única
          região `aria-live` e com link para a matéria — BUG-022). */}

      <div className="mx-auto mb-10 max-w-6xl px-3 py-2">
        {showHero && heroContent ? (
          <HeroCard
            title={heroContent.title}
            href={`/${heroContent.owner_username}/${heroContent.slug}`}
            imageUrl={heroContent.hero_image_url}
            imageAlt={heroContent.hero_image_alt}
            caption={heroContent.caption}
            credit={heroContent.credit}
            subtitle={heroContent.subtitle}
          />
        ) : null}
      </div>

      <div className="mx-auto max-w-6xl px-3">
        {highlights.length > 0 ? (
          <section aria-label="Destaques" className="mb-10">
            <div className="grid gap-6 md:grid-cols-3">
              {highlights.map((slot) =>
                slot.slot_key.startsWith('ad_') ? (
                  <div
                    key={slot.slot_key}
                    className="rounded-2xl border border-border bg-card p-3 text-card-foreground shadow-sm">
                    <AdBanner ad={slot.content} />
                  </div>
                ) : (
                  <div
                    key={slot.slot_key}
                    className="rounded-2xl border border-border bg-card p-5 text-card-foreground shadow-sm">
                    <ContentList contentList={[slot.content]} />
                  </div>
                ),
              )}
            </div>
          </section>
        ) : null}

        <section aria-label="Últimas">
          <h2 className="mb-6 font-display text-2xl text-foreground">Últimas</h2>
          <ContentList
            contentList={ranking}
            emptyStateProps={{
              title: 'Nenhum conteúdo publicado ainda',
              description: 'Quando eu cheguei era tudo mato...',
            }}
          />
        </section>
      </div>
    </DefaultLayout>
  );
}

export const getStaticProps = getStaticPropsRevalidate(async () => {
  const slots = await homeSlot.findAll();
  const hero = slots.find((s) => s.slot_key === 'hero');

  const slotContentIds = new Set(slots.map((s) => s.content.id));

  const highlightsRaw = slots.filter(
    (s) => s.slot_key !== 'hero' && (!s.expires_at || new Date(s.expires_at) >= new Date()),
  );

  const highlights = highlightsRaw.map((s) => ({
    slot_key: s.slot_key,
    content: {
      id: s.content.id,
      owner_username: s.content.owner_username,
      slug: s.content.slug,
      title: s.content.title,
      summary: s.content.summary,
      source_url: s.content.source_url,
      type: s.content.type,
      published_at: s.content.published_at,
      kind: s.content.kind,
      hero_image_url: s.content.hero_image_url,
      hero_image_alt: s.content.hero_image_alt,
    },
  }));

  const results = await content.findWithStrategy({
    strategy: 'relevant',
    where: {
      parent_id: null,
      status: ['published', 'corrected'],
    },
    attributes: {
      exclude: ['body'],
    },
    page: 1,
    per_page: 12,
  });

  const ranking = results.rows.filter((c) => !slotContentIds.has(c.id)).slice(0, 6);

  return {
    props: {
      heroContent: hero ? JSON.parse(JSON.stringify(hero.content)) : null,
      highlights: JSON.parse(JSON.stringify(highlights)),
      ranking: JSON.parse(JSON.stringify(ranking)),
    },
    revalidate: 60,
  };
});
