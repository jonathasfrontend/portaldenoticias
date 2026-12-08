import { randomUUID } from 'node:crypto';

import orchestrator from 'tests/orchestrator.js';
import RequestBuilder from 'tests/request-builder';

beforeAll(async () => {
  await orchestrator.waitForAllServices();
  await orchestrator.dropAllTables();
  await orchestrator.runPendingMigrations();
});

describe('Campos editoriais de mídia e resumo', () => {
  test('PATCH aceita capa, legenda, crédito, subtítulo e resumo', async () => {
    const requestBuilder = new RequestBuilder('/api/v1/contents');
    const user = await requestBuilder.buildUser();

    const contentObject = await orchestrator.createContent({
      owner_id: user.id,
      title: 'Matéria com capa',
      body: 'Corpo da matéria com capa.',
      status: 'published',
    });

    const { response, responseBody } = await requestBuilder.patch(`/${user.username}/${contentObject.slug}`, {
      hero_image_url: 'https://example.com/foto.jpg',
      hero_image_alt: 'Fachada do prédio da bolsa',
      caption: 'Fachada da bolsa em São Paulo',
      credit: 'Foto / Agência Brasil',
      subtitle: 'Linha fina da matéria',
      summary: 'Resumo curto para listagem e compartilhamento.',
    });

    expect(response.status).toBe(200);
    expect(responseBody).toStrictEqual(
      expect.objectContaining({
        hero_image_url: 'https://example.com/foto.jpg',
        hero_image_alt: 'Fachada do prédio da bolsa',
        caption: 'Fachada da bolsa em São Paulo',
        credit: 'Foto / Agência Brasil',
        subtitle: 'Linha fina da matéria',
        summary: 'Resumo curto para listagem e compartilhamento.',
      }),
    );
  });

  test('PATCH rejeita capa sem texto alternativo', async () => {
    const requestBuilder = new RequestBuilder('/api/v1/contents');
    const user = await requestBuilder.buildUser();

    const contentObject = await orchestrator.createContent({
      owner_id: user.id,
      title: 'Matéria sem alt',
      body: 'Corpo da matéria sem alt.',
      status: 'published',
    });

    const { response, responseBody } = await requestBuilder.patch(`/${user.username}/${contentObject.slug}`, {
      hero_image_url: 'https://example.com/foto.jpg',
    });

    expect(response.status).toBe(400);
    expect(responseBody).toStrictEqual(
      expect.objectContaining({
        name: 'ValidationError',
        key: 'hero_image_alt',
      }),
    );
  });

  test('PATCH rejeita URL de capa fora de HTTP/HTTPS', async () => {
    const requestBuilder = new RequestBuilder('/api/v1/contents');
    const user = await requestBuilder.buildUser();

    const contentObject = await orchestrator.createContent({
      owner_id: user.id,
      title: 'Matéria com FTP',
      body: 'Corpo da matéria com FTP.',
      status: 'published',
    });

    const { response, responseBody } = await requestBuilder.patch(`/${user.username}/${contentObject.slug}`, {
      hero_image_url: 'ftp://example.com/foto.jpg',
      hero_image_alt: 'Imagem por FTP',
    });

    expect(response.status).toBe(400);
    expect(responseBody).toStrictEqual(
      expect.objectContaining({
        name: 'ValidationError',
        key: 'hero_image_url',
      }),
    );
  });

  test('PATCH rejeita section_id que não aponta para uma editoria existente', async () => {
    const requestBuilder = new RequestBuilder('/api/v1/contents');
    const user = await requestBuilder.buildUser();

    const contentObject = await orchestrator.createContent({
      owner_id: user.id,
      title: 'Matéria com editoria inexistente',
      body: 'Corpo da matéria com editoria inexistente.',
      status: 'published',
    });

    const { response, responseBody } = await requestBuilder.patch(`/${user.username}/${contentObject.slug}`, {
      section_id: randomUUID(),
    });

    expect(response.status).toBe(400);
    expect(responseBody).toStrictEqual(
      expect.objectContaining({
        name: 'ValidationError',
        key: 'section_id',
      }),
    );
  });

  test('matéria exibe capa, legenda, crédito, subtítulo e selo na página', async () => {
    const requestBuilder = new RequestBuilder('/api/v1/contents');
    const user = await requestBuilder.buildUser({ with: ['create:content:news', 'publish:content'] });

    const { response: createResponse, responseBody: created } = await requestBuilder.post({
      title: 'Matéria com capa renderizada',
      body: 'Corpo da matéria com capa renderizada.',
      status: 'published',
      type: 'news',
      kind: 'news',
      hero_image_url: 'https://example.com/capa-renderizada.jpg',
      hero_image_alt: 'Vista aérea da cidade ao amanhecer',
      caption: 'Vista aérea da cidade ao amanhecer',
      credit: 'Foto / Agência Brasil',
      subtitle: 'Linha fina exibida na capa',
      summary: 'Resumo da matéria com capa renderizada.',
    });

    expect(createResponse.status).toBe(201);

    const pageResponse = await fetch(`${orchestrator.webserverUrl}/${user.username}/${created.slug}`);
    // O React intercala `<!-- -->` entre texto e expressões na renderização SSR.
    const html = (await pageResponse.text()).replace(/<!-- -->/g, '');

    expect(pageResponse.status).toBe(200);
    expect(html).toContain('https://example.com/capa-renderizada.jpg');
    expect(html).toContain('Vista aérea da cidade ao amanhecer');
    expect(html).toContain('Crédito: Foto / Agência Brasil');
    expect(html).toContain('Linha fina exibida na capa');
    expect(html).toContain('Notícia');
  });

  test('resumo aparece na listagem e em og:description', async () => {
    const requestBuilder = new RequestBuilder('/api/v1/contents');
    const user = await requestBuilder.buildUser();

    const contentObject = await orchestrator.createContent({
      owner_id: user.id,
      title: 'Matéria com resumo',
      body: 'Corpo da matéria com resumo.',
      status: 'published',
    });

    await requestBuilder.patch(`/${user.username}/${contentObject.slug}`, {
      summary: 'Resumo publicado na listagem.',
    });

    const listResponse = await requestBuilder.get('?strategy=new');
    const listed = listResponse.responseBody.find((row) => row.id === contentObject.id);

    expect(listed.summary).toBe('Resumo publicado na listagem.');

    const pageResponse = await fetch(`${orchestrator.webserverUrl}/${user.username}/${contentObject.slug}`);
    const html = await pageResponse.text();

    expect(pageResponse.status).toBe(200);
    expect(html).toContain('Resumo publicado na listagem.');
    expect(html).toContain('property="og:description"');
  });
});
