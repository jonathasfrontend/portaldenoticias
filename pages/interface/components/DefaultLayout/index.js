import { GoToTopButton } from '@tabnews/ui';

import { Box, BreakingBar, Footer, Header, NewsletterForm, SectionNav } from '@/TabNewsUI';
import { Head } from 'pages/interface';

export default function DefaultLayout({ children, containerWidth = 'large', metadata }) {
  return (
    <Box sx={{ minHeight: '100vh', backgroundColor: 'canvas.default' }}>
      {metadata && <Head metadata={metadata} />}
      <Box
        as="a"
        href="#conteudo"
        sx={{
          position: 'absolute',
          left: '-9999px',
          top: 0,
          zIndex: 100,
          py: 2,
          px: 3,
          backgroundColor: 'canvas.default',
          color: 'fg.default',
          '&:focus': { left: 0 },
        }}>
        Pular para o conteúdo
      </Box>
      <Header />
      <BreakingBar />
      <Box sx={{ maxWidth: containerWidth, marginX: 'auto', width: '100%', px: [2, null, null, 4], pt: 3 }}>
        <SectionNav />
      </Box>
      <Box
        as="main"
        id="conteudo"
        tabIndex={-1}
        maxWidth={containerWidth}
        sx={{
          marginX: 'auto',
          display: 'flex',
          flexWrap: 'wrap',
          padding: [2, null, null, 4],
          paddingTop: [3, null, null, 4],
        }}>
        {children}
      </Box>
      <Box sx={{ maxWidth: containerWidth, marginX: 'auto', width: '100%', paddingX: [2, null, null, 4] }}>
        <NewsletterForm />
      </Box>
      <Footer
        maxWidth={containerWidth}
        sx={{
          marginX: 'auto',
          paddingX: [2, null, null, 4],
          paddingTop: 3,
        }}
      />
      <GoToTopButton target="header" />
    </Box>
  );
}
