import logger from 'infra/logger.js';
import controller from 'models/controller.js';

const { logRequest } = controller;

vi.mock('infra/logger.js');

function createResponse(statusCode = 200) {
  const listeners = {};
  const response = {
    statusCode,
    on: vi.fn((event, callback) => {
      listeners[event] = callback;
    }),
  };

  response.finish = () => listeners.finish?.();

  return response;
}

describe('Controller', () => {
  describe('logRequest', () => {
    const next = vi.fn();
    let response;

    beforeEach(() => {
      logger.info.mockClear();
      next.mockClear();
      response = createResponse();
    });

    function logAndFinish(request) {
      logRequest(request, response, next);
      response.finish();
    }

    it('should log request information', () => {
      const request = {
        headers: {
          'x-forwarded-for': 'test',
          'user-agent': 'test',
        },
        body: {
          body: 'test',
        },
        context: {
          test: 'test',
        },
      };

      logRequest(request, response, next);

      expect(next).toHaveBeenCalled();
      expect(logger.info).not.toHaveBeenCalled();

      response.finish();

      expect(logger.info).toHaveBeenCalledWith(
        expect.objectContaining({
          headers: [request.headers],
          body: [request.body],
          context: request.context,
          status_code: 200,
        }),
      );
    });

    it('should call logger.info only with headers and body in array format', () => {
      logAndFinish({});

      expect(logger.info).toHaveBeenCalledWith(
        expect.objectContaining({
          headers: [{}],
          body: [{}],
          context: {},
        }),
      );
      expect(next).toHaveBeenCalled();
    });

    it('should not log extra request params', () => {
      const request = {
        other: {
          'x-forwarded-for': 'test',
          'user-agent': 'test',
        },
      };

      logAndFinish(request);

      expect(logger.info).toHaveBeenCalledWith(
        expect.objectContaining({
          headers: [{}],
          body: [{}],
          context: {},
        }),
      );
      expect(next).toHaveBeenCalled();
    });

    it('should truncate long "requestBody.body"', () => {
      const request = {
        headers: {
          'x-forwarded-for': 'test',
          'user-agent': 'test',
        },
        body: {
          body: 'test'.repeat(1000),
        },
        context: {
          test: 'test',
        },
      };

      logAndFinish(request);

      expect(logger.info).toHaveBeenCalledWith(
        expect.objectContaining({
          headers: [request.headers],
          body: [{ body: 'test'.repeat(74) + 't...' }],
          context: request.context,
        }),
      );
      expect(next).toHaveBeenCalled();
    });

    it('should redact sensitive data', () => {
      const request = {
        headers: {
          authorization: 'sensitive',
          cookie: 'sensitive',
          'access-control-allow-headers': 'omit',
          forwarded: 'omit',
          'x-vercel-proxy-signature': 'omit',
          'x-vercel-sc-headers': 'omit',
          'x-vercel-oidc-token': 'omit',
          'other-header': 'test',
        },
        body: {
          body: 'test',
          email: 'test@email.com',
          password: 'password',
        },
        context: {
          test: 'test',
        },
      };

      logAndFinish(request);

      expect(logger.info).toHaveBeenCalledWith(
        expect.objectContaining({
          headers: [
            {
              authorization: '**',
              cookie: '**',
              'other-header': 'test',
            },
          ],
          body: [{ body: 'test', email: '**', password: '**' }],
          context: request.context,
        }),
      );
      expect(next).toHaveBeenCalled();
    });

    it('should redact sensitive data with long "body"', () => {
      const request = {
        headers: {
          authorization: 'sensitive',
          cookie: 'sensitive',
          'other-header': 'test',
        },
        body: {
          body: 'test'.repeat(1000),
          email: 'test',
          password: 'test',
        },
        context: {
          test: 'test',
        },
      };

      logAndFinish(request);

      expect(logger.info).toHaveBeenCalledWith(
        expect.objectContaining({
          headers: [
            {
              authorization: '**',
              cookie: '**',
              'other-header': 'test',
            },
          ],
          body: [{ body: 'test'.repeat(74) + 't...', email: '**', password: '**' }],
          context: request.context,
        }),
      );
      expect(next).toHaveBeenCalled();
    });

    it('should log only "id" and "username" among the user data', () => {
      const request = {
        context: {
          user: {
            id: 'test_id',
            username: 'username',
            description: 'description',
          },
        },
      };

      logAndFinish(request);

      expect(logger.info).toHaveBeenCalledWith(
        expect.objectContaining({
          headers: [{}],
          body: [{}],
          context: {
            user: {
              id: request.context.user.id,
              username: request.context.user.username,
            },
          },
        }),
      );
      expect(next).toHaveBeenCalled();
    });

    it('should log non string "requestBody.body"', () => {
      const request = {
        headers: {
          'x-forwarded-for': 'test',
          'user-agent': 'test',
        },
        body: {
          body: { test: 'test' },
        },
        context: {
          test: 'test',
        },
      };

      logAndFinish(request);

      expect(logger.info).toHaveBeenCalledWith(
        expect.objectContaining({
          headers: [request.headers],
          body: [request.body],
          context: request.context,
        }),
      );
      expect(next).toHaveBeenCalled();
    });

    it('should include request_id, route and duration for correlation', () => {
      const request = {
        method: 'GET',
        url: '/api/v1/test',
        context: {
          requestId: 'request-id-test',
        },
      };

      logAndFinish(request);

      expect(logger.info).toHaveBeenCalledWith(
        expect.objectContaining({
          message: 'Requisição concluída.',
          request_id: 'request-id-test',
          method: 'GET',
          route: '/api/v1/test',
          status_code: 200,
          duration_ms: expect.any(Number),
        }),
      );
    });
  });
});
