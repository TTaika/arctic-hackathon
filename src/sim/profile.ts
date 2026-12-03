// buildProfile: owned by hub-sim-w1.
import type { SimApi } from '../../shared/types.ts';

export const buildProfile: SimApi['buildProfile'] = async () => {
  throw new Error('sim.buildProfile is not implemented yet');
};
