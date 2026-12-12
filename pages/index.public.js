import { getStaticPropsRevalidate } from 'next-swr';

import { AdBanner, Box, ContentList, DefaultLayout, HeroCard } from '@/TabNewsUI';
import webserver from 'infra/webserver.js';
import content from 'models/content.js';
import homeSlot from 'models/home-slot.js';

export default function Home({ heroContent, highlights, ranking }) {
  const showHero = !!heroContent?.id;

  return (
    <DefaultLayout
      metadata={{
        title: 'TabNews: notícias e análises de tecnologia',
        description: 'Reportagens, análises e discussões sobre tecnologia, programação e o mundo do trabalho.',
        canonical: '/',
        image: `${webserver.host}/default-image-share.png`,
        image_alt: 'TabNews',
      }}>
      {/* O plantão é renderizado pela `BreakingBar` do DefaultLayout (única
          região `aria-live` e com link para a matéria — BUG-022). */}

      <Box sx={{ maxWidth: 'max-content', marginX: 'auto', px: 3, py: 2, mb: 3 }}>
        {showHero && heroContent && (
          <HeroCard
            title={heroContent.title}
            href={`/${heroContent.owner_username}/${heroContent.slug}`}
            imageUrl={heroContent.hero_image_url}
            imageAlt={heroContent.hero_image_alt}
            caption={heroContent.caption}
            credit={heroContent.credit}
            subtitle={heroContent.subtitle}
          />
        )}
      </Box>

      <Box sx={{ maxWidth: 'max-content', marginX: 'auto', px: 3 }}>
        <Box sx={{ display: 'grid', gap: 3, gridTemplateColumns: ['1fr', '1fr 1fr', '1fr 1fr 1fr'], mb: 3 }}>
          {highlights.map((slot) =>
            slot.slot_key.startsWith('ad_') ? (
              <Box
                key={slot.slot_key}
                sx={{
                  display: 'grid',
                  p: 3,
                  borderWidth: 1,
                  borderStyle: 'solid',
                  borderColor: 'border.default',
                  borderRadius: '6px',
                }}>
                <AdBanner ad={slot.content} />
              </Box>
            ) : (
              <ContentList key={slot.slot_key} contentList={[slot.content]} />
            ),
          )}
        </Box>

        <ContentList
          contentList={ranking}
          emptyStateProps={{
            title: 'Nenhum conteúdo publicado ainda',
            description: 'Quando eu cheguei era tudo mato...',
          }}
        />
      </Box>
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
