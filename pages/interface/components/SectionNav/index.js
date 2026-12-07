import useSWR from 'swr';

import { Box, Link } from '@/TabNewsUI';

export default function SectionNav({ sections: sectionsFromProps }) {
  const { data } = useSWR('/api/v1/sections', {
    revalidateOnFocus: false,
  });

  const sections = sectionsFromProps ?? data?.body ?? [];

  if (!sections.length) {
    return null;
  }

  return (
    <Box
      as="nav"
      aria-label="Editorias"
      sx={{
        display: 'flex',
        flexWrap: 'wrap',
        gap: 3,
        width: '100%',
        mb: 3,
        pb: 2,
        borderBottomWidth: 1,
        borderBottomStyle: 'solid',
        borderColor: 'border.default',
        fontSize: 1,
      }}>
      {sections.map((section) => (
        <Link key={section.id} href={`/editoria/${section.slug}`}>
          {section.name}
        </Link>
      ))}
    </Box>
  );
}
