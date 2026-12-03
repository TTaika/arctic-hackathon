// Sector: simulation. Owner: see ownership.json. Replace these stubs; keep the SimApi signatures.
import type { SimApi } from '../../shared/types.ts';

export const buildProfile: SimApi['buildProfile'] = async () => {
  throw new Error('sim.buildProfile is not implemented yet');
};

export const generateQueries: SimApi['generateQueries'] = async () => {
  throw new Error('sim.generateQueries is not implemented yet');
};

export const runSimulation: SimApi['runSimulation'] = async () => {
  throw new Error('sim.runSimulation is not implemented yet');
};
