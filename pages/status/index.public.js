import dynamic from 'next/dynamic';
import { getStaticPropsRevalidate } from 'next-swr';
import useSWR from 'swr';

import { DefaultLayout } from '@/TabNewsUI';
import analytics from 'models/analytics.js';
import { useUser } from 'pages/interface';

const BarChart = dynamic(() => import('@/Charts').then((mod) => mod.BarChart));
const Graph = dynamic(() => import('@/Graph'));

function StatusLabel({ variant, children }) {
  const tones = {
    success: 'border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300',
    danger: 'border-red-500/30 bg-red-500/10 text-red-700 dark:text-red-300',
    default: 'border-border bg-muted text-muted-foreground',
  };
  return (
    <span
      className={`inline-flex items-center rounded-full border px-2 py-0.5 text-xs font-medium ${tones[variant] || tones.default}`}>
      {children}
    </span>
  );
}

function StatusRow({ label, children }) {
  return (
    <div className="flex flex-wrap items-center gap-2 py-1 text-sm">
      <span className="text-muted-foreground">{label}</span>
      <span className="inline-flex flex-wrap items-center gap-1">{children}</span>
    </div>
  );
}

export default function Page({ usersCreated, rootContentPublished, childContentPublished, votesGraph, votesTaken }) {
  const { user } = useUser();

  const {
    data: { body: votes },
  } = useSWR(user?.features?.includes('update:content:others') ? '/api/v1/status/votes' : null, {
    fallbackData: { body: { votesGraph } },
    refreshInterval: 60_000,
    shouldRetryOnError: false,
    dedupingInterval: 30_000,
    revalidateOnFocus: false,
  });

  const votesAmount = votes.votesGraph.edges.reduce((acc, curr) => acc + (curr.value || 0), 0);

  const { data: statusData, isLoading: statusObjectIsLoading } = useSWR('/api/v1/status', {
    refreshInterval: 1000 * 10,
  });
  const statusObject = statusData?.body;

  return (
    <DefaultLayout metadata={{ title: 'Estatísticas e Status do Site' }}>
      <div className="flex w-full flex-col gap-6">
        <h1 className="font-display text-3xl font-semibold tracking-tight">Estatísticas e Status do Site</h1>

        <BarChart title="Novos cadastros" data={usersCreated} yDataKey="cadastros" />

        <BarChart title="Novas publicações" data={rootContentPublished} yDataKey="conteudos" name="conteúdos" />

        <BarChart title="Novas respostas" data={childContentPublished} yDataKey="respostas" />

        <BarChart title="Novas qualificações" data={votesTaken} yDataKey="votos" />

        <Graph title={`Rede de qualificações (últimas ${votesAmount})`} data={votes.votesGraph} />

        <section className="space-y-2">
          <h2 className="font-display text-2xl font-semibold tracking-tight">Banco de Dados</h2>

          {!statusObjectIsLoading && (
            <div className="grid gap-1">
              <StatusRow label="Status:">
                <StatusLabel variant={statusObject?.dependencies.database.status ? 'success' : 'danger'}>
                  {statusObject?.dependencies.database.status}
                </StatusLabel>
              </StatusRow>
              <StatusRow label="Conexões disponíveis:">
                <StatusLabel variant={statusObject?.dependencies.database.max_connections > 70 ? 'success' : 'danger'}>
                  {statusObject?.dependencies.database.max_connections}
                </StatusLabel>
              </StatusRow>
              <StatusRow label="Conexões abertas:">
                <StatusLabel
                  variant={
                    statusObject?.dependencies.database.opened_connections <
                    statusObject?.dependencies.database.max_connections * 0.7
                      ? 'success'
                      : 'danger'
                  }>
                  {statusObject?.dependencies.database.opened_connections}
                </StatusLabel>
              </StatusRow>
              <StatusRow label="Latência:">
                <StatusLabel
                  variant={statusObject?.dependencies.database.latency.first_query < 200 ? 'success' : 'danger'}>
                  {`${Math.round(statusObject?.dependencies.database.latency.first_query)}ms`}
                </StatusLabel>
                <StatusLabel
                  variant={statusObject?.dependencies.database.latency.second_query < 200 ? 'success' : 'danger'}>
                  {`${Math.round(statusObject?.dependencies.database.latency.second_query)}ms`}
                </StatusLabel>
                <StatusLabel
                  variant={statusObject?.dependencies.database.latency.third_query < 200 ? 'success' : 'danger'}>
                  {`${Math.round(statusObject?.dependencies.database.latency.third_query)}ms`}
                </StatusLabel>
              </StatusRow>
              <StatusRow label="Versão do PostgreSQL:">
                <StatusLabel variant={statusObject?.dependencies.database.version ? 'success' : 'danger'}>
                  {statusObject?.dependencies.database.version}
                </StatusLabel>
              </StatusRow>
            </div>
          )}
        </section>

        <section className="space-y-2">
          <h2 className="font-display text-2xl font-semibold tracking-tight">Servidor Web</h2>

          {!statusObjectIsLoading && (
            <div className="grid gap-1">
              <StatusRow label="Status:">
                <StatusLabel variant={statusObject?.dependencies.webserver.status ? 'success' : 'danger'}>
                  {statusObject?.dependencies.webserver.status}
                </StatusLabel>
              </StatusRow>
              <StatusRow label="Provedor:">
                <StatusLabel variant={statusObject?.dependencies.webserver.provider ? 'success' : 'danger'}>
                  {statusObject?.dependencies.webserver.provider}
                </StatusLabel>
              </StatusRow>
              <StatusRow label="Ambiente:">
                <StatusLabel variant={statusObject?.dependencies.webserver.environment ? 'success' : 'danger'}>
                  {statusObject?.dependencies.webserver.environment}
                </StatusLabel>
              </StatusRow>
              <StatusRow label="Região na AWS:">
                <StatusLabel variant={statusObject?.dependencies.webserver.aws_region ? 'success' : 'danger'}>
                  {statusObject?.dependencies.webserver.aws_region}
                </StatusLabel>
              </StatusRow>
              <StatusRow label="Região na Vercel:">
                <StatusLabel variant={statusObject?.dependencies.webserver.vercel_region ? 'success' : 'danger'}>
                  {statusObject?.dependencies.webserver.vercel_region}
                </StatusLabel>
              </StatusRow>
              <StatusRow label="Timezone:">
                <StatusLabel variant={statusObject?.dependencies.webserver.timezone ? 'success' : 'danger'}>
                  {statusObject?.dependencies.webserver.timezone}
                </StatusLabel>
              </StatusRow>
              <StatusRow label="Autor do último commit:">
                <StatusLabel variant={statusObject?.dependencies.webserver.last_commit_author ? 'success' : 'danger'}>
                  <span className="inline-block max-w-[170px] truncate align-bottom">
                    {statusObject?.dependencies.webserver.last_commit_author}
                  </span>
                </StatusLabel>
              </StatusRow>
              <StatusRow label="SHA do commit:">
                <StatusLabel
                  variant={statusObject?.dependencies.webserver.last_commit_message_sha ? 'success' : 'danger'}>
                  <span className="inline-block max-w-[170px] truncate align-bottom">
                    {statusObject?.dependencies.webserver.last_commit_message_sha}
                  </span>
                </StatusLabel>
              </StatusRow>
              <StatusRow label="Versão do Node.js:">
                <StatusLabel variant={statusObject?.dependencies.webserver.version ? 'success' : 'danger'}>
                  {statusObject?.dependencies.webserver.version}
                </StatusLabel>
              </StatusRow>
            </div>
          )}
        </section>

        <section className="space-y-2">
          <h2 className="font-display text-2xl font-semibold tracking-tight">Contribuidores</h2>

          <a href="https://github.com/filipedeschamps/tabnews.com.br/graphs/contributors">
            <picture>
              <img
                src="https://contributors-img.web.app/image?repo=filipedeschamps/tabnews.com.br&max=500"
                alt="Lista de contribuidores"
                width="100%"
              />
            </picture>
          </a>
        </section>
      </div>
    </DefaultLayout>
  );
}

export const getStaticProps = getStaticPropsRevalidate(async () => {
  const childContentPublished = await analytics.getChildContentsPublished();
  const rootContentPublished = await analytics.getRootContentsPublished();
  const usersCreated = await analytics.getUsersCreated();
  const votesGraph = await analytics.getVotesGraph();
  const votesTaken = await analytics.getVotesTaken();

  return {
    props: {
      usersCreated,
      rootContentPublished,
      childContentPublished,
      votesGraph,
      votesTaken,
    },
    revalidate: 30,
    swr: { refreshInterval: 1000 * 60 * 5 },
  };
});
