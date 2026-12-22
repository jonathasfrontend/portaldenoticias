import { DefaultLayout, DefaultLayoutText, Link, LinkText, Text } from '../components';

export const DailyDigestEmailText = ({ username, contents }) => {
  const items = contents.map((content) => `- ${content.title}: ${content.url}`).join('\n');

  return DefaultLayoutText({
    username,
    content: `Veja as principais notícias publicadas hoje:

${items}

Acesse sua página de Publicações para ver as novidades e escolher quais assuntos deseja receber da newsletter do MARCO.`,
  });
};

export const DailyDigestEmailHtml = ({ username, contents }) => (
  <DefaultLayout username={username} previewText="Resumo diário das notícias do MARCO">
    <Text>Veja as principais notícias publicadas hoje:</Text>

    {contents.map((content) => (
      <Text key={content.url} style={text}>
        <Link href={content.url}>{content.title}</Link>
      </Text>
    ))}

    <Text style={text}>
      Acesse sua página de Publicações para ver as novidades e escolher quais assuntos deseja receber da newsletter do
      MARCO.
    </Text>

    <LinkText>Você recebe este e-mail porque assinou a newsletter do MARCO.</LinkText>
  </DefaultLayout>
);

DailyDigestEmailHtml.PreviewProps = {
  username: 'User',
  contents: [{ title: 'Título da notícia', url: 'https://marco.local/noticia' }],
};

export default DailyDigestEmailHtml;

const text = {
  margin: '12px 0',
};
