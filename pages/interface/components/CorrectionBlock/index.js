import { format } from 'date-fns';
import { ptBR } from 'date-fns/locale';

import { Box, Text } from '@/TabNewsUI';

function formatDate(date) {
  try {
    return format(new Date(date), "d 'de' MMMM 'de' yyyy", { locale: ptBR });
  } catch {
    return '';
  }
}

export default function CorrectionBlock({ corrections = [], publishedAt, updatedAt }) {
  const hasCorrection = corrections.length > 0;
  // Tolerância de 1s: no create, published_at (Node) pode ficar ~1ms atrás de
  // updated_at (default now() do banco) sem que haja edição alguma.
  const wasUpdated = updatedAt && publishedAt && new Date(updatedAt) - new Date(publishedAt) > 1000;

  if (!hasCorrection && !wasUpdated) {
    return null;
  }

  return (
    <Box
      as="section"
      aria-label="Correções e atualizações"
      sx={{
        width: '100%',
        mt: 4,
        p: 3,
        borderRadius: '6px',
        borderWidth: 1,
        borderStyle: 'solid',
        borderColor: 'border.default',
        backgroundColor: 'canvas.subtle',
        fontSize: 1,
      }}>
      {wasUpdated && (
        <Text as="p" sx={{ m: 0, mb: hasCorrection ? 2 : 0, color: 'fg.muted' }}>
          Esta matéria foi atualizada em {formatDate(updatedAt)}.
        </Text>
      )}

      {hasCorrection && (
        <>
          <Text as="h2" sx={{ m: 0, mb: 2, fontSize: 1, fontWeight: 'semibold' }}>
            Correções
          </Text>
          <Box as="ul" sx={{ m: 0, pl: 4 }}>
            {corrections.map((correction) => (
              <Box as="li" key={correction.id} sx={{ mb: 1 }}>
                <Text>
                  <strong>{formatDate(correction.created_at)}:</strong> {correction.text}
                </Text>
              </Box>
            ))}
          </Box>
        </>
      )}
    </Box>
  );
}
