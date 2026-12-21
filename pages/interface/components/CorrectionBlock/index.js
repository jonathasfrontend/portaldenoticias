import { format } from 'date-fns';
import { ptBR } from 'date-fns/locale';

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
    <section
      aria-label="Correções e atualizações"
      className="mt-4 w-full rounded-2xl border border-border bg-muted p-5 text-sm">
      {wasUpdated && (
        <p className={hasCorrection ? 'm-0 mb-2 text-muted-foreground' : 'm-0 text-muted-foreground'}>
          Esta matéria foi atualizada em {formatDate(updatedAt)}.
        </p>
      )}

      {hasCorrection && (
        <>
          <h2 className="m-0 mb-2 text-sm font-semibold">Correções</h2>
          <ul className="m-0 list-disc pl-5">
            {corrections.map((correction) => (
              <li key={correction.id} className="mb-1">
                <span>
                  <strong>{formatDate(correction.created_at)}:</strong> {correction.text}
                </span>
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  );
}
