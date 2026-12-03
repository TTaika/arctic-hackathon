// API client. Same interface for the real server and the mock (?mock=1, ?mock=thin, ?mock=error).
// Shapes: shared/types.ts. Endpoints: CONTRACT.md.
import { createMockApi } from './mock/mockApi.js';

export const mockMode = new URLSearchParams(location.search).get('mock');

async function call(method, path, body) {
  const res = await fetch(path, {
    method,
    headers: body ? { 'content-type': 'application/json' } : undefined,
    body: body ? JSON.stringify(body) : undefined,
  });
  let data = null;
  try {
    data = await res.json();
  } catch {
    /* empty or non-JSON body */
  }
  if (!res.ok) throw new Error((data && data.error) || `${method} ${path} failed with ${res.status}`);
  return data;
}

const realApi = {
  health: () => call('GET', '/api/health'),
  /** @returns {Promise<import('../../../shared/types').AnalysisSummary[]>} */
  listAnalyses: () => call('GET', '/api/analyses'),
  /** @returns {Promise<{id: string}>} */
  createAnalysis: (product, options) => call('POST', '/api/analyses', { product, options }),
  /** @returns {Promise<import('../../../shared/types').Analysis>} */
  getAnalysis: (id) => call('GET', `/api/analyses/${encodeURIComponent(id)}`),
  /** @returns {Promise<import('../../../shared/types').InviteResult[]>} */
  sendInvites: (id, domains) => call('POST', `/api/analyses/${encodeURIComponent(id)}/invites`, { domains }),
  /** @returns {Promise<{invites, sales, focus, ranking}>} */
  syncSales: (id) => call('POST', `/api/analyses/${encodeURIComponent(id)}/sync-sales`),
  /** @returns {Promise<{id: string}>} */
  rerun: (id) => call('POST', `/api/analyses/${encodeURIComponent(id)}/rerun`),
  /** @returns {Promise<import('../../../shared/types').Watch>} Creates or refreshes the Keenable monitor (contract v2). */
  watch: (id) => call('POST', `/api/analyses/${encodeURIComponent(id)}/watch`),
  creemStatus: () => call('GET', '/api/creem/status'),
  testCheckout: (affiliateCode) => call('POST', '/api/creem/test-checkout', { affiliateCode }),
};

export const api = mockMode ? createMockApi(mockMode) : realApi;
