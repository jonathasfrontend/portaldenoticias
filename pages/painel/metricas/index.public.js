import { Select } from '@tabnews/ui';
import dynamic from 'next/dynamic';
import { useRouter } from 'next/router';
import { useEffect, useState } from 'react';
import useSWR from 'swr';

import { Box, Button, DefaultLayout, Flash, FormControl, Heading, Link, Text, TextInput } from '@/TabNewsUI';
import { useUser } from 'pages/interface';

// recharts sai do First Load da rota: chunk assíncrono carregado na hidratação.
// SSR mantido (dynamic padrão) — o gráfico hoje renderiza título/container no HTML.
const BarChart = dynamic(() => import('@/Charts').then((mod) => mod.BarChart));

// Espelha `pages/api/v1/analytics/editorial`: `create:content:news` não basta.
const EDITORIAL_FEATURES = ['review:content', 'publish:content', 'manage:sections'];

export default function MetricasPage() {
  const router = useRouter();
  const { user, isLoading: isUserLoading } = useUser();

  const canAccess = user?.features?.some((feature) => EDITORIAL_FEATURES.includes(feature));

  const [section, setSection] = useState('');
  const [author, setAuthor] = useState('');
  const [range, setRange] = useState('7');
  const [filters, setFilters] = useState({ section: '', author: '', range: '7' });

  const query = new URLSearchParams({ range: filters.range });

  if (filters.section) query.set('section', filters.section);
  if (filters.author) query.set('author', filters.author);

  const { data, isLoading } = useSWR(canAccess ? `/api/v1/analytics/editorial?${query.toString()}` : null, {
    revalidateOnFocus: false,
  });

  const metrics = data?.body;

  useEffect(() => {
    if (!isUserLoading && !user) {
      router.push('/login?redirect=/painel/metricas');
    }
  }, [isUserLoading, user, router]);

  function handleSubmit(event) {
    event.preventDefault();
    setFilters({ section: section.trim(), author: author.trim(), range });
  }

  if (isUserLoading) {
    return (
      <DefaultLayout metadata={{ title: 'Métricas editoriais' }}>
        <Heading>Carregando...</Heading>
      </DefaultLayout>
    );
  }

  if (!user || !canAccess) {
    return (
      <DefaultLayout metadata={{ title: 'Métricas editoriais' }}>
        <Flash variant="danger">Você não possui permissão para acessar as métricas editoriais.</Flash>
      </DefaultLayout>
    );
  }

  return (
    <DefaultLayout metadata={{ title: 'Métricas editoriais' }}>
      <Box sx={{ width: '100%' }}>
        <Heading as="h1" sx={{ mb: 2 }}>
          Métricas editoriais
        </Heading>
        <Text as="p" sx={{ mb: 3, color: 'fg.muted' }}>
          Visualizações agregadas por matéria. Nenhum dado individual de leitor é exposto.
        </Text>

        <Box
          as="form"
          onSubmit={handleSubmit}
          sx={{
            display: 'grid',
            gap: 3,
            gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))',
            alignItems: 'end',
            p: 4,
            mb: 4,
            borderWidth: 1,
            borderStyle: 'solid',
            borderColor: 'border.default',
            borderRadius: '6px',
          }}>
          <FormControl id="section">
            <FormControl.Label>Editoria (slug)</FormControl.Label>
            <TextInput value={section} onChange={(event) => setSection(event.target.value)} placeholder="tecnologia" />
          </FormControl>

          <FormControl id="author">
            <FormControl.Label>Autor (username)</FormControl.Label>
            <TextInput value={author} onChange={(event) => setAuthor(event.target.value)} placeholder="fulano" />
          </FormControl>

          <FormControl id="range">
            <FormControl.Label>Período</FormControl.Label>
            <Select value={range} onChange={(event) => setRange(event.target.value)}>
              <Select.Option value="7">Últimos 7 dias</Select.Option>
              <Select.Option value="30">Últimos 30 dias</Select.Option>
            </Select>
          </FormControl>

          <Button type="submit" variant="primary">
            Filtrar
          </Button>
        </Box>

        {isLoading && <Text>Carregando métricas...</Text>}

        {metrics && !metrics.available && (
          <Flash variant="warning" sx={{ mb: 3 }}>
            O serviço de analytics está indisponível no momento. Os totais abaixo podem aparecer zerados.
          </Flash>
        )}

        {metrics && (
          <>
            <Box
              sx={{
                p: 4,
                mb: 4,
                borderWidth: 1,
                borderStyle: 'solid',
                borderColor: 'border.default',
                borderRadius: '6px',
              }}>
              <BarChart
                title={`Visualizações por dia (${metrics.range} dias)`}
                data={metrics.series}
                yDataKey="views"
                name="Visualizações"
              />
            </Box>

            <Heading as="h2" sx={{ fontSize: 2, mb: 2 }}>
              Matérias mais lidas
            </Heading>

            {metrics.totals.length === 0 ? (
              <Text>Nenhuma matéria publicada no período com os filtros atuais.</Text>
            ) : (
              <Box as="ol" sx={{ display: 'grid', gap: 2, padding: 0, margin: 0, listStyle: 'none' }}>
                {metrics.totals.map((metric) => (
                  <Box
                    as="li"
                    key={metric.id}
                    sx={{
                      display: 'flex',
                      flexWrap: 'wrap',
                      gap: 2,
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      p: 3,
                      borderWidth: 1,
                      borderStyle: 'solid',
                      borderColor: 'border.default',
                      borderRadius: '6px',
                    }}>
                    <Box sx={{ flex: 1, minWidth: '200px' }}>
                      <Link href={metric.path} sx={{ fontWeight: 'semibold', wordBreak: 'break-word' }}>
                        {metric.title}
                      </Link>
                      <Text as="p" sx={{ fontSize: 0, color: 'fg.muted' }}>
                        {metric.owner_username}
                      </Text>
                    </Box>
                    <Text sx={{ fontWeight: 'semibold' }}>{metric.views} visualizações</Text>
                  </Box>
                ))}
              </Box>
            )}
          </>
        )}
      </Box>
    </DefaultLayout>
  );
}
