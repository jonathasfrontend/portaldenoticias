// Limpeza de estado client-side sensível no logout (SEC-014).
//   - SWR: invalida todo o cache global sem revalidar (o usuário saiu).
//   - Service worker: pede a remoção do cache runtime via postMessage.
// Ambos os passos são tolerantes a ausência: sem `mutateFn` ou sem
// `swController` (SW não registrado), a função apenas não faz aquele passo.
export function clearClientSession({ mutateFn, swController }) {
  if (mutateFn) {
    mutateFn(() => true, undefined, { revalidate: false });
  }

  if (swController) {
    swController.postMessage({ type: 'CLEAR_CACHE' });
  }
}
