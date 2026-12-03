// runSimulation: owned by hub-sim-w3.
import type { SimApi } from '../../shared/types.ts';

export const runSimulation: SimApi['runSimulation'] = async () => {
  throw new Error('sim.runSimulation is not implemented yet');
};
