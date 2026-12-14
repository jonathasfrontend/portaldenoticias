// Chave fixa de teste para infra/totp-crypto.js (base64 de 32 bytes).
process.env.TOTP_ENCRYPTION_KEY ??= Buffer.alloc(32, 7).toString('base64');

// Mock only in jsdom environment.
if (typeof document !== 'undefined') {
  global.CSS = {
    supports: vi.fn().mockImplementation(() => {
      return false;
    }),
  };
}
