// The custom cars of nfsu2.xyz, added to the stock cars' planner data and part keys (data/newcars.json,
// written by tools/extract_newcars.mjs). They are not in the dealer's list: a savegame can hold them, but
// the app never puts one into it as a new car.
import newcars from './newcars.json';
import planner from './planner.json';
import stockcars from './stockcars.json';
import ug1 from './ug1.json';

export const CUSTOM_IDS = Object.keys(newcars.cars);
/** With the Underground 1 vinyls and spoilers of nfsu2.xyz (data/ug1.json), offered only for Revived. */
export const planners = { ...planner, cars: { ...planner.cars, ...newcars.cars }, ug1 };
export const stock = { ...stockcars, ...Object.fromEntries(CUSTOM_IDS.map((id) => [id, { index: -1, rating: 0, keys: newcars.stock[id] }])) };
const MAKERS = { HS2000: ['Honda', 'S2000'], INTEGRA: ['Acura', 'Integra'], IMPREZA25: ['Subaru', 'Impreza 2.5 RS'] };
/** Like the entries of the game data's car list, for the lists of the planner. */
export const CUSTOM_CARS = CUSTOM_IDS.map((id) => ({ id, maker: MAKERS[id]?.[0] ?? '', name: `${MAKERS[id]?.[0] ?? ''} ${MAKERS[id]?.[1] ?? id}`.trim() }));
/** The cars the planner can plan: the game's, and the custom ones of Underground 2 Revived. */
export const plannerCars = (game, revived = true) => (revived ? [...game.original.cars, ...CUSTOM_CARS] : game.original.cars);
/** The stock car each custom car is built on: the profile holds the car as that one. */
export const BASE_OF = { HS2000: 'RSX', INTEGRA: 'RSX', IMPREZA25: 'IMPREZAWRX' };
/** The Underground 1 parts of nfsu2.xyz as the savegame keeps them: [key, the key the car's record holds instead]. */
export const MOD_PARTS = [...ug1.vinyls.map((v) => [v.k, 0]), ...Object.values(ug1.spoilers).flat().map((s) => [s.k, s.from])];
