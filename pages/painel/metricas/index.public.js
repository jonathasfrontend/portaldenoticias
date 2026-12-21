import dynamic from 'next/dynamic';
import { useRouter } from 'next/router';
import { useEffect, useState } from 'react';
import useSWR from 'swr';

import { DefaultLayout, Link } from '@/TabNewsUI';
import { Alert, AlertDescription } from '@/ui/alert';
import { Button } from '@/ui/button';
import { Card, CardContent } from '@/ui/card';
import { Input } from '@/ui/input';
import { Label } from '@/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/ui/select';
import { useUser } from 'pages/interface';

const BarChart = dynamic(() => import('@/Charts').then((mod) => mod.BarChart));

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
        <p className="text-sm text-muted-foreground">Carregando...</p>
      </DefaultLayout>
    );
  }

  if (!user || !canAccess) {
    return (
      <DefaultLayout metadata={{ title: 'Métricas editoriais' }}>
        <Alert variant="destructive">
          <AlertDescription>Você não possui permissão para acessar as métricas editoriais.</AlertDescription>
        </Alert>
      </DefaultLayout>
    );
  }

  return (
    <DefaultLayout metadata={{ title: 'Métricas editoriais' }}>
      <div className="w-full space-y-6">
        <div className="space-y-2">
          <h1 className="font-display text-3xl font-semibold tracking-tight">Métricas editoriais</h1>
          <p className="text-sm text-muted-foreground">
            Visualizações agregadas por matéria. Nenhum dado individual de leitor é exposto.
          </p>
        </div>

        <Card>
          <CardContent className="p-4">
            <form onSubmit={handleSubmit} className="grid items-end gap-4 md:grid-cols-[repeat(3,minmax(0,1fr))_auto]">
              <div className="space-y-2">
                <Label htmlFor="section">Editoria (slug)</Label>
                <Input
                  id="section"
                  value={section}
                  onChange={(event) => setSection(event.target.value)}
                  placeholder="tecnologia"
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor="author">Autor (username)</Label>
                <Input
                  id="author"
                  value={author}
                  onChange={(event) => setAuthor(event.target.value)}
                  placeholder="fulano"
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor="range">Período</Label>
                <Select value={range} onValueChange={setRange}>
                  <SelectTrigger id="range" aria-label="Período">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="7">Últimos 7 dias</SelectItem>
                    <SelectItem value="30">Últimos 30 dias</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <Button type="submit">Filtrar</Button>
            </form>
          </CardContent>
        </Card>

        {isLoading && <p className="text-sm text-muted-foreground">Carregando métricas...</p>}

        {metrics && !metrics.available && (
          <Alert>
            <AlertDescription>
              O serviço de analytics está indisponível no momento. Os totais abaixo podem aparecer zerados.
            </AlertDescription>
          </Alert>
        )}

        {metrics && (
          <>
            <BarChart
              title={`Visualizações por dia (${metrics.range} dias)`}
              data={metrics.series}
              yDataKey="views"
              name="Visualizações"
            />

            <div className="space-y-3">
              <h2 className="font-display text-2xl font-semibold tracking-tight">Matérias mais lidas</h2>

              {metrics.totals.length === 0 ? (
                <p className="text-sm text-muted-foreground">
                  Nenhuma matéria publicada no período com os filtros atuais.
                </p>
              ) : (
                <ol className="m-0 grid list-none gap-2 p-0">
                  {metrics.totals.map((metric) => (
                    <li key={metric.id}>
                      <Card>
                        <CardContent className="flex flex-wrap items-center justify-between gap-3 p-4">
                          <div className="min-w-[200px] flex-1">
                            <Link href={metric.path} className="font-semibold">
                              {metric.title}
                            </Link>
                            <p className="text-sm text-muted-foreground">{metric.owner_username}</p>
                          </div>
                          <span className="font-semibold">{metric.views} visualizações</span>
                        </CardContent>
                      </Card>
                    </li>
                  ))}
                </ol>
              )}
            </div>
          </>
        )}
      </div>
    </DefaultLayout>
  );
}
