import { ValidationError } from 'errors';

// Fase 0A, Item 2 — verificação server-side do token do Turnstile.
// Sem `TURNSTILE_SECRET_KEY` (desenvolvimento local), a verificação é pulada
// e o fluxo não é bloqueado; com a chave presente, o token é validado no
// endpoint oficial da Cloudflare antes da rota continuar.
const SITEVERIFY_URL = 'https://challenges.cloudflare.com/turnstile/v0/siteverify';
const VERIFY_TIMEOUT_MS = 5_000;

async function verify(postedValues = {}) {
  const secret = process.env.TURNSTILE_SECRET_KEY;

  if (!secret) {
    return { skipped: true };
  }

  const token = typeof postedValues.turnstile_token === 'string' ? postedValues.turnstile_token.trim() : '';

  if (!token) {
    throw new ValidationError({
      message: 'Verificação anti-bot pendente.',
      action: 'Responda ao desafio do Turnstile antes de enviar o formulário.',
      errorLocationCode: 'MODEL:TURNSTILE:VERIFY:TOKEN_NOT_FOUND',
      key: 'turnstile_token',
    });
  }

  const requestBody = new URLSearchParams({ secret, response: token });

  if (typeof postedValues.remoteip === 'string' && postedValues.remoteip) {
    requestBody.set('remoteip', postedValues.remoteip);
  }

  let siteverifyResponse;

  try {
    siteverifyResponse = await fetch(SITEVERIFY_URL, {
      method: 'POST',
      body: requestBody,
      signal: AbortSignal.timeout(VERIFY_TIMEOUT_MS),
    });
  } catch (error) {
    // Falha de rede/timeouth do siteverify não deve bloquear o usuário
    // definitivamente, mas também não pode passar em silêncio: devolve erro
    // tratável para a rota decidir (a rota atual propaga ao cliente).
    throw new ValidationError({
      message: 'Não foi possível verificar o desafio anti-bot agora.',
      action: 'Tente novamente em instantes.',
      errorLocationCode: 'MODEL:TURNSTILE:VERIFY:SITEVERIFY_UNAVAILABLE',
      key: 'turnstile_token',
      stack: error.stack,
    });
  }

  const result = await siteverifyResponse.json().catch(() => null);

  if (!siteverifyResponse.ok || !result?.success) {
    throw new ValidationError({
      message: 'A verificação anti-bot falhou.',
      action: 'Tente novamente; se persistir, recarregue a página.',
      errorLocationCode: 'MODEL:TURNSTILE:VERIFY:CHALLENGE_FAILED',
      key: 'turnstile_token',
      context: {
        error_codes: result?.['error-codes'] ?? [],
      },
    });
  }

  return { skipped: false, success: true };
}

export default Object.freeze({ verify });
