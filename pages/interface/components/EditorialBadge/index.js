import { Label } from '@/TabNewsUI';

const KIND_LABELS = {
  news: 'Notícia',
  analysis: 'Análise',
  opinion: 'Opinião',
  tutorial: 'Tutorial',
};

export default function EditorialBadge({ kind }) {
  const label = KIND_LABELS[kind];

  if (!label) {
    return null;
  }

  return (
    <Label variant="accent" sx={{ fontSize: 0 }}>
      {label}
    </Label>
  );
}
