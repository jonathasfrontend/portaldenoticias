import ContentLoader from 'react-content-loader';

import { useTheme } from '@/TabNewsUI';

/**
 * @param {import('react-content-loader').IContentLoaderProps} props
 */
export default function SkeletonLoader(props) {
  const { resolvedColorMode } = useTheme();
  void resolvedColorMode;

  return (
    <ContentLoader
      backgroundColor="var(--muted)"
      foregroundColor="var(--muted-foreground)"
      title="Carregando..."
      speed={1}
      {...props}
    />
  );
}
