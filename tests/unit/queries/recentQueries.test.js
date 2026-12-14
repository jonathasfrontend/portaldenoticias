import ad from 'models/advertisement';
import authorization from 'models/authorization.js';
import content from 'models/content.js';
import { getRecentStaticProps } from 'queries/recentQueries';

vi.mock('models/content.js', () => ({
  default: {
    findWithStrategy: vi.fn(),
  },
}));

vi.mock('models/advertisement', () => ({
  default: {
    getRandom: vi.fn(),
  },
}));

vi.mock('models/authorization.js', () => ({
  default: {
    filterOutput: vi.fn((_userTryingToGet, _feature, values) => values),
  },
}));

vi.mock('models/user.js', () => ({
  default: {
    createAnonymous: vi.fn(() => anonymousUser),
  },
}));

vi.mock('infra/webserver', () => ({
  default: {
    isBuildTime: false,
  },
}));

const anonymousUser = Object.freeze({ id: 'anonymous', features: ['read:content:list'] });

beforeEach(() => {
  vi.clearAllMocks();
});

describe('getRecentStaticProps', () => {
  test('redireciona página vazia além da última válida com revalidate far', async () => {
    content.findWithStrategy.mockResolvedValue({ rows: [], pagination: { lastPage: 3 } });

    const getStaticProps = getRecentStaticProps({
      strategy: 'new',
      where: {},
      basePath: '/recentes/todos',
      revalidate: 1,
    });

    const result = await getStaticProps({ params: { page: '5' } });

    expect(result.redirect.destination).toBe('/recentes/todos/3');
    expect(result.revalidate).toBe(10);
  });

  test('redireciona página vazia dentro do intervalo com revalidate near', async () => {
    content.findWithStrategy.mockResolvedValue({ rows: [], pagination: { lastPage: 3 } });

    const getStaticProps = getRecentStaticProps({
      strategy: 'new',
      where: {},
      basePath: '/recentes/comentarios',
      revalidate: 1,
    });

    const result = await getStaticProps({ params: { page: '2' } });

    expect(result.redirect.destination).toBe('/recentes/comentarios/3');
    expect(result.revalidate).toBe(1);
  });

  test('página 1 vazia retorna props com lista vazia, sem redirect', async () => {
    content.findWithStrategy.mockResolvedValue({ rows: [], pagination: { lastPage: 1 } });
    ad.getRandom.mockResolvedValue([]);

    const getStaticProps = getRecentStaticProps({
      strategy: 'new',
      where: {},
      basePath: '/recentes/todos',
      revalidate: 1,
    });

    const result = await getStaticProps({ params: { page: '1' } });

    expect(result.redirect).toBeUndefined();
    expect(result.props.contentListFound).toStrictEqual([]);
    expect(result.revalidate).toBe(1);
  });

  test('aplica filterOutput read:content:list, sorteia anúncio e repassa strategy/where/attributes', async () => {
    const contentRow = { id: 'c1', title: 'Título' };
    const adRow = { id: 'a1' };

    content.findWithStrategy.mockResolvedValue({ rows: [contentRow], pagination: { lastPage: 1 } });
    ad.getRandom.mockResolvedValue([adRow]);

    const where = { parent_id: null, status: ['published', 'corrected'] };
    const attributes = { exclude: ['body'] };

    const getStaticProps = getRecentStaticProps({
      strategy: 'new',
      where,
      attributes,
      basePath: '/recentes/pagina',
      revalidate: 60,
    });

    const result = await getStaticProps({ params: {} });

    expect(content.findWithStrategy).toHaveBeenCalledWith({
      strategy: 'new',
      where,
      attributes,
      page: 1,
      per_page: 30,
    });
    expect(authorization.filterOutput.mock.calls[0][0]).toBe(anonymousUser);
    expect(authorization.filterOutput).toHaveBeenCalledWith(anonymousUser, 'read:content:list', [contentRow]);
    expect(authorization.filterOutput).toHaveBeenCalledWith(anonymousUser, 'read:ad:list', [adRow]);
    expect(ad.getRandom).toHaveBeenCalledWith(1);
    expect(result.props.adFound).toStrictEqual(adRow);
    expect(result.props.contentListFound).toStrictEqual([contentRow]);
    expect(result.revalidate).toBe(60);
  });

  test('adCount 0 não busca anúncio e não define prop de anúncio', async () => {
    content.findWithStrategy.mockResolvedValue({ rows: [], pagination: { lastPage: 1 } });

    const getStaticProps = getRecentStaticProps({
      strategy: 'new',
      where: {},
      attributes: { exclude: ['body'] },
      basePath: '/recentes/classificados',
      revalidate: 10,
      adCount: 0,
    });

    const result = await getStaticProps({ params: {} });

    expect(ad.getRandom).not.toHaveBeenCalled();
    expect(authorization.filterOutput).toHaveBeenCalledTimes(1);
    expect(result.props.adFound).toBeUndefined();
    expect(result.props.adsFound).toBeUndefined();
  });

  test('adProp adsFound com adCount 3 devolve o array inteiro', async () => {
    content.findWithStrategy.mockResolvedValue({ rows: [], pagination: { lastPage: 1 } });
    const ads = [{ id: 'a1' }, { id: 'a2' }, { id: 'a3' }];
    ad.getRandom.mockResolvedValue(ads);

    const getStaticProps = getRecentStaticProps({
      strategy: 'relevant',
      where: {},
      basePath: '/pagina',
      revalidate: 60,
      adCount: 3,
      adProp: 'adsFound',
    });

    const result = await getStaticProps({ params: {} });

    expect(ad.getRandom).toHaveBeenCalledWith(3);
    expect(result.props.adsFound).toStrictEqual(ads);
    expect(result.props).not.toHaveProperty('adFound');
  });

  test('transformContentList roda após filterOutput', async () => {
    const rows = [{ id: 'c1', body: 'original' }];
    content.findWithStrategy.mockResolvedValue({ rows, pagination: { lastPage: 1 } });
    ad.getRandom.mockResolvedValue([]);

    authorization.filterOutput.mockImplementationOnce((_userTryingToGet, _feature, values) =>
      values.map((row) => ({ ...row, secure: true })),
    );

    const getStaticProps = getRecentStaticProps({
      strategy: 'new',
      where: {},
      basePath: '/recentes/todos',
      revalidate: 1,
      transformContentList: (contentListFound) => {
        for (const content of contentListFound) {
          content.processed = true;
        }
        return contentListFound;
      },
    });

    const result = await getStaticProps({ params: {} });

    expect(result.props.contentListFound).toStrictEqual([
      { id: 'c1', body: 'original', secure: true, processed: true },
    ]);
  });

  test('params inválidos retornam notFound sem consultar conteúdo', async () => {
    const getStaticProps = getRecentStaticProps({
      strategy: 'new',
      where: {},
      basePath: '/recentes/todos',
      revalidate: 1,
    });

    const result = await getStaticProps({ params: { page: 'banana' } });

    expect(result).toStrictEqual({ notFound: true });
    expect(content.findWithStrategy).not.toHaveBeenCalled();
  });

  test('lastPage ausente redireciona para a página 1', async () => {
    content.findWithStrategy.mockResolvedValue({ rows: [], pagination: {} });

    const getStaticProps = getRecentStaticProps({
      strategy: 'new',
      where: {},
      basePath: '/recentes/classificados',
      revalidate: 10,
      adCount: 0,
    });

    const result = await getStaticProps({ params: { page: '9' } });

    expect(result.redirect.destination).toBe('/recentes/classificados/1');
  });
});
