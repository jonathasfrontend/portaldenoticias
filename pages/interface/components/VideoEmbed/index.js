import { Box } from '@/TabNewsUI';
import embed from 'models/embed.js';

export default function VideoEmbed({ src, title, ...props }) {
  const parsedEmbed = embed.parseEmbed(src);

  if (!parsedEmbed) {
    return null;
  }

  if (parsedEmbed.kind === 'audio') {
    return (
      <Box
        as="figure"
        sx={{ width: '100%', maxWidth: '100%', mt: 2, mb: 3, display: 'grid', gap: 1 }}
        {...props}>
        <audio controls preload="metadata" src={parsedEmbed.src} style={{ width: '100%', maxWidth: '100%' }}>
          <track kind="captions" />
        </audio>
        {title && (
          <Box as="figcaption" sx={{ fontSize: 0, color: 'fg.muted' }}>
            {title}
          </Box>
        )}
      </Box>
    );
  }

  return (
    <Box
      as="figure"
      sx={{ width: '100%', maxWidth: '100%', mt: 2, mb: 3, display: 'grid', gap: 1 }}
      {...props}>
      <Box sx={{ position: 'relative', width: '100%', maxWidth: '100%', paddingBottom: '56.25%' }}>
        <Box
          as="iframe"
          src={parsedEmbed.src}
          title={title || 'Vídeo incorporado'}
          loading="lazy"
          allow="accelerometer; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
          allowFullScreen
          referrerPolicy="strict-origin-when-cross-origin"
          sx={{
            position: 'absolute',
            inset: 0,
            width: '100%',
            height: '100%',
            maxWidth: '100%',
            border: 0,
          }}
        />
      </Box>
      {title && (
        <Box as="figcaption" sx={{ fontSize: 0, color: 'fg.muted' }}>
          {title}
        </Box>
      )}
    </Box>
  );
}
