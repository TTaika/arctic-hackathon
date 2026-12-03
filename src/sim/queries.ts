// generateQueries: owned by hub-sim-w2.
import type { SimApi } from '../../shared/types.ts';

export const generateQueries: SimApi['generateQueries'] = async () => {
  throw new Error('sim.generateQueries is not implemented yet');
};
