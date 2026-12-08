import { DefaultLayout, DefaultLayoutText, Link, LinkText, Text } from '../components';

export const DailyDigestEmailText = ({ username, contents }) => {
  const items = contents.map((content) => `- ${content.title}: ${content.url}`).join('\n');

  return DefaultLayoutText({
    username,
    content: `Veja as principais notícias publicadas hoje:

${items}`,
  });
};

export const DailyDigestEmailHtml = ({ username, contents }) => (
  <DefaultLayout username={username} previewText="Resumo diário das notícias do TabNews">
    <Text>Veja as principais notícias publicadas hoje:</Text>

    {contents.map((content) => (
      <Text key={content.url} style={text}>
        <Link href={content.url}>{content.title}</Link>
      </Text>
    ))}

    <LinkText>Você recebe este e-mail porque assinou a newsletter do TabNews.</LinkText>
  </DefaultLayout>
);

DailyDigestEmailHtml.PreviewProps = {
  username: 'User',
  contents: [{ title: 'Título da notícia', url: 'https://tabnews.com.br/noticia' }],
};

export default DailyDigestEmailHtml;

const text = {
  margin: '12px 0',
};
