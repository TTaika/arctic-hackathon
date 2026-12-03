// Sector: simulation (src/sim). SimApi, contract v1.
// Each function lives in its own file so workers can build them side by side.
import type { SimApi } from '../../shared/types.ts';
import { buildProfile as buildProfileImpl } from './profile.ts';
import { generateQueries as generateQueriesImpl } from './queries.ts';
import { runSimulation as runSimulationImpl } from './simulate.ts';
import { simulateDecisions as simulateDecisionsImpl } from './decisions.ts';

export const buildProfile: SimApi['buildProfile'] = buildProfileImpl;
export const generateQueries: SimApi['generateQueries'] = generateQueriesImpl;
export const runSimulation: SimApi['runSimulation'] = runSimulationImpl;
export const simulateDecisions: SimApi['simulateDecisions'] = simulateDecisionsImpl;
