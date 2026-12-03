// Mock API with the same interface as realApi in ../api.js. Variant: '1' (full), 'thin', 'error'.
// Stub: the mock worker replaces this with a fixture-backed implementation.
export function createMockApi(variant) {
  const nope = async () => {
    throw new Error(`mock '${variant}' not built yet`);
  };
  return {
    health: nope,
    listAnalyses: async () => [],
    createAnalysis: nope,
    getAnalysis: nope,
    sendInvites: nope,
    syncSales: nope,
    rerun: nope,
    creemStatus: nope,
    testCheckout: nope,
  };
}
