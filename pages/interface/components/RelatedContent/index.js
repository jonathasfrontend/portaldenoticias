import { Box, Heading, Link, PastTime, Text } from '@/TabNewsUI';

export default function RelatedContent({ related, title = 'Leia também', ...props }) {
  if (!related?.length) {
    return null;
  }

  return (
    <Box
      as="section"
      aria-labelledby="related-content-heading"
      sx={{
        width: '100%',
        mt: 4,
        p: 4,
        borderWidth: 1,
        borderStyle: 'solid',
        borderColor: 'border.default',
        borderRadius: '6px',
      }}
      {...props}>
      <Heading as="h2" id="related-content-heading" sx={{ fontSize: 2, mb: 3 }}>
        {title}
      </Heading>

      <Box as="ul" sx={{ display: 'grid', gap: 2, padding: 0, margin: 0, listStyle: 'none' }}>
        {related.map((content) => (
          <Box as="li" key={content.id} sx={{ display: 'grid', gap: 1 }}>
            <Link
              href={`/${content.owner_username}/${content.slug}`}
              sx={{ fontWeight: 'semibold', wordBreak: 'break-word' }}>
              {content.title}
            </Link>
            <Text sx={{ fontSize: 0, color: 'fg.muted' }}>
              {content.owner_username} · <PastTime date={content.published_at || content.created_at} direction="n" />
            </Text>
          </Box>
        ))}
      </Box>
    </Box>
  );
}
