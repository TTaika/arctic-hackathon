// Sector: CREEM. Owner: see ownership.json. Replace these stubs; keep the CreemApi signatures.
import type { CreemApi } from '../../shared/types.ts';

export const status: CreemApi['status'] = async () => ({ configured: false, mode: 'test', error: 'not implemented yet' });

export const sendInvites: CreemApi['sendInvites'] = async () => {
  throw new Error('creem.sendInvites is not implemented yet');
};

export const listInvites: CreemApi['listInvites'] = async () => {
  throw new Error('creem.listInvites is not implemented yet');
};

export const getSales: CreemApi['getSales'] = async () => {
  throw new Error('creem.getSales is not implemented yet');
};

export const createTestCheckout: CreemApi['createTestCheckout'] = async () => {
  throw new Error('creem.createTestCheckout is not implemented yet');
};
