import { Box, Heading, Link, Text } from '@/TabNewsUI';

// Capa editorial (Fase 1, Item 3). P1.2: quando recebe `title` e `href`,
// a manchete vira link — o destaque principal precisa ser clicável
// (BUG-013). Sem título/href, mantém o comportamento anterior de figura.
export default function HeroCard({ title, href, imageUrl, imageAlt, caption, credit, subtitle }) {
  if (!title && !subtitle && !imageUrl) {
    return null;
  }

  return (
    <Box as="figure" sx={{ m: 0, mb: 3, width: '100%' }}>
      {title && href && (
        <Heading as="h2" sx={{ mt: 0, mb: 3, fontSize: 4 }}>
          <Link href={href} sx={{ color: 'fg.default', ':hover': { color: 'accent.fg' } }}>
            {title}
          </Link>
        </Heading>
      )}

      {title && !href && (
        <Heading as="h2" sx={{ mt: 0, mb: 3, fontSize: 4 }}>
          {title}
        </Heading>
      )}

      {subtitle && (
        <Text as="p" sx={{ mt: 0, mb: 3, fontSize: 2, color: 'fg.muted', lineHeight: '1.4' }}>
          {subtitle}
        </Text>
      )}

      {imageUrl && (
        <Box
          as="img"
          src={imageUrl}
          alt={imageAlt ?? ''}
          loading="lazy"
          referrerPolicy="no-referrer"
          sx={{
            display: 'block',
            width: '100%',
            aspectRatio: '16 / 9',
            objectFit: 'cover',
            borderRadius: '6px',
            backgroundColor: 'canvas.subtle',
          }}
        />
      )}

      {(caption || credit) && (
        <Box
          as="figcaption"
          sx={{
            display: 'flex',
            justifyContent: 'space-between',
            gap: 2,
            mt: 1,
            fontSize: 0,
            color: 'fg.muted',
          }}>
          {caption && <Text>{caption}</Text>}
          {credit && <Text sx={{ whiteSpace: 'nowrap' }}>Crédito: {credit}</Text>}
        </Box>
      )}
    </Box>
  );
}
