// Limitador de tentativas por chave (ex.: `totp:<user_id>`) para os fluxos de
// 2FA que verificam senha. Upstash REST quando configurado; fallback local em
// `Map` com expiração por timestamp. Disponibilidade acima de bloqueio: qualquer
// falha ao falar com o Upstash libera a tentativa (fail-open).
const DEFAULT_LIMIT = 5;
const DEFAULT_WINDOW_SECONDS = 300;

const localStore = new Map();

function isUpstashConfigured() {
  return Boolean(process.env.UPSTASH_REDIS_REST_URL && process.env.UPSTASH_REDIS_REST_TOKEN);
}

async function consume(key, { limit = DEFAULT_LIMIT, windowSeconds = DEFAULT_WINDOW_SECONDS } = {}) {
  if (isUpstashConfigured()) {
    return await consumeUpstash(key, { limit, windowSeconds });
  }

  return consumeLocal(key, { limit, windowSeconds });
}

async function reset(key) {
  if (isUpstashConfigured()) {
    return await resetUpstash(key);
  }

  localStore.delete(key);
}

async function consumeUpstash(key, { limit, windowSeconds }) {
  try {
    const response = await fetch(`${process.env.UPSTASH_REDIS_REST_URL}/pipeline`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${process.env.UPSTASH_REDIS_REST_TOKEN}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify([
        ['INCR', key],
        // `NX` mantém o TTL original: a janela não se estende em tentativas negadas.
        ['EXPIRE', key, windowSeconds, 'NX'],
      ]),
    });

    if (!response.ok) {
      throw new Error(`Upstash REST respondeu "${response.status}".`);
    }

    const results = await response.json();
    const count = Number(results?.[0]?.result);

    return { success: count <= limit };
  } catch (error) {
    console.error({
      message: 'Falha ao consultar o Upstash no limitador de tentativas; liberando por disponibilidade (fail-open).',
      action: 'Verifique a disponibilidade e as credenciais do Upstash.',
      key,
      error: error.message,
    });

    return { success: true };
  }
}

async function resetUpstash(key) {
  try {
    const response = await fetch(`${process.env.UPSTASH_REDIS_REST_URL}/pipeline`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${process.env.UPSTASH_REDIS_REST_TOKEN}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify([['DEL', key]]),
    });

    if (!response.ok) {
      throw new Error(`Upstash REST respondeu "${response.status}".`);
    }
  } catch (error) {
    console.error({
      message: 'Falha ao resetar chave no Upstash no limitador de tentativas.',
      action: 'Verifique a disponibilidade e as credenciais do Upstash.',
      key,
      error: error.message,
    });
  }
}

function consumeLocal(key, { limit, windowSeconds }) {
  const now = Date.now();
  const entry = localStore.get(key);

  // Limpeza preguiçosa da entrada expirada.
  if (entry && entry.expiresAt <= now) {
    localStore.delete(key);
  }

  const existing = localStore.get(key);

  if (!existing) {
    localStore.set(key, { count: 1, expiresAt: now + windowSeconds * 1000 });
    return { success: true };
  }

  existing.count += 1;

  if (existing.count > limit) {
    // A janela não se estende em tentativas negadas.
    return { success: false };
  }

  return { success: true };
}

export default Object.freeze({
  consume,
  reset,
});
