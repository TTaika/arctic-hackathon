// Sector: ranking. Owner: see ownership.json. Replace these stubs; keep the RankApi signatures.
import type { RankApi } from '../../shared/types.ts';

export const rankSources: RankApi['rankSources'] = async () => {
  throw new Error('rank.rankSources is not implemented yet');
};

export const computeFocus: RankApi['computeFocus'] = () => {
  throw new Error('rank.computeFocus is not implemented yet');
};
