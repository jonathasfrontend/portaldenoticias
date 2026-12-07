import { Box, Text } from '@/TabNewsUI';

export default function HeroCard({ imageUrl, imageAlt, caption, credit, subtitle }) {
  if (!subtitle && !imageUrl) {
    return null;
  }

  return (
    <Box as="figure" sx={{ m: 0, mb: 3, width: '100%' }}>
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
            maxHeight: '480px',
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
