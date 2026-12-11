// The planner's state: which car is planned, its part keys with undo, saved plans and the game folder.
// Plans are kept in this browser as the slots that differ from the dealer's car.
import { useEffect, useMemo, useState } from 'react';
import { planners, stock } from '../../data/custom.js';
import { applyDesign, intoSlot, readDesign, writeDesign } from '../../planner/design.js';
import { forgetFolder, fromFiles, fromHandle, fromServer, granted, recallFolder, rememberFolder } from '../../planner/game/files.js';
import { openPlanner, SLOT_COUNT, transfer } from '../../planner/model.js';
import { nameHash } from '../../save/records.js';
import { handleName } from '../../save/slots.js';
import { customColours, mergeColours } from '../../save/web.js';
import { cleanOwn, ownFromList, ownToList } from '../../planner/own.js';
import { cleanSettings, randomLook } from '../../planner/random.js';

const STORE = 'nfsu2-planner';
export const CAR_IDS = Object.keys(planners.cars);

const diffOf = (keys, base) => Object.fromEntries(keys.flatMap((k, i) => (k === base[i] ? [] : [[i, k]])));
const withDiff = (base, diff) => base.map((k, i) => diff?.[i] ?? k);

/** Only what can be a plan gets through: a known car and slot numbers with 32 bit keys. */
function cleanPlan(plan) {
  if (!plan || !planners.cars[plan.carId] || typeof plan.diff !== 'object') return null;
  const diff = Object.fromEntries(Object.entries(plan.diff ?? {})
    .filter(([slot, key]) => Number(slot) >= 0 && Number(slot) < SLOT_COUNT && Number.isInteger(key) && key >= 0 && key <= 0xffffffff));
  const author = String(plan.author ?? '').slice(0, 40);
  const own = ownToList(ownFromList(plan.own));
  return { id: String(plan.id), name: String(plan.name ?? '').slice(0, 40), carId: plan.carId, diff, ...(author && { author }), ...(own.length && { own }) };
}

function load() {
  let stored = {};
  try {
    stored = JSON.parse(localStorage.getItem(STORE)) ?? {};
  } catch {
    // A broken entry starts over.
  }
  const drafts = {};
  for (const [carId, diff] of Object.entries(stored.drafts ?? {})) {
    const plan = cleanPlan({ id: '', carId, diff });
    if (plan) drafts[carId] = plan.diff;
  }
  // Which car of the savegame was being planned, and what was not written into it yet.
  const { path, key } = stored.saved ?? {};
  const savedDrafts = Object.entries(stored.savedDrafts ?? {})
    .filter(([, keys]) => Array.isArray(keys) && keys.length === SLOT_COUNT && keys.every((k) => Number.isInteger(k) && k >= 0 && k <= 0xffffffff));
  return {
    carId: planners.cars[stored.carId] ? stored.carId : '240SX',
    drafts,
    plans: (Array.isArray(stored.plans) ? stored.plans : []).map(cleanPlan).filter(Boolean),
    saved: typeof path === 'string' && typeof key === 'string' ? { path, key } : null,
    savedDrafts: Object.fromEntries(savedDrafts.slice(-40)),
    category: typeof stored.category === 'string' ? stored.category : 'body',
    author: typeof stored.author === 'string' ? stored.author.slice(0, 40) : '',
    random: cleanSettings(stored.random),
    // Own colours (Revived) per car being planned, not yet written into a savegame.
    owns: Object.fromEntries(Object.entries(stored.owns ?? {}).slice(-40).map(([key, own]) => [key, cleanOwn(own, true)]).filter(([, own]) => Object.keys(own).length)),
  };
}

export function usePlanner(garage, { revived = true } = {}) {
  const offer = { revived }; // the Underground 1 vinyls and spoilers of nfsu2.xyz only for Revived
  const [state, setState] = useState(load);
  const { saved, savedDrafts, category } = state;
  const setSaved = (value) => setState((s) => ({ ...s, saved: value })); // { path, key } of a car of the savegame
  const setSavedDrafts = (change) => setState((s) => ({ ...s, savedDrafts: change(s.savedDrafts) }));
  const setCategory = (value) => setState((s) => ({ ...s, category: value }));
  const [history, setHistory] = useState({}); // per car: { past, future }
  const [folder, setFolder] = useState(null); // the opened game folder
  const [remembered, setRemembered] = useState(null); // its handle from last time
  const [folderError, setFolderError] = useState(false);
  const [checking, setChecking] = useState(true); // looking for the folder of last time
  const [itemIds, setItemIds] = useState({});
  const [notice, setNotice] = useState(null); // [key, vars]
  const [thrown, setThrown] = useState(0); // random looks so far: the lists start over after each
  const [offerSave, setOfferSave] = useState(false); // ask for a savegame after the folder was chosen

  useEffect(() => {
    try {
      localStorage.setItem(STORE, JSON.stringify(state));
    } catch {
      // Without storage the plans last until the page closes.
    }
  }, [state]);
  useEffect(() => {
    (async () => {
      // A private installation names the place of its own game files; then nothing has to be picked.
      if (window.DYNO_FILES) return setFolder(await fromServer(window.DYNO_FILES));
      const handle = await recallFolder();
      if (!handle) return;
      setRemembered(handle);
      if (await granted(handle)) setFolder(await fromHandle(handle));
    })().catch(() => setFolderError(true)).finally(() => setChecking(false));
  }, []);

  const saveCars = (garage.profile?.cars ?? []).filter((c) => planners.cars[c.carId]);
  const car = saved && garage.profile?.path === saved.path ? saveCars.find((c) => c.key === saved.key) ?? null : null;
  const carId = car?.carId ?? state.carId;
  const planner = useMemo(() => openPlanner(planners, stock, carId, offer), [carId, revived]);
  const id = car ? `${saved.path}|${car.key}|${car.hash}` : carId;
  const original = car ? car.keys : planner.stock;
  const keys = car ? savedDrafts[id] ?? car.keys : withDiff(planner.stock, state.drafts[carId]);

  // Own colours that nfsu2.xyz kept for this car in MODPARTS.DAT.
  const custom = useMemo(() => {
    if (!car) return null;
    const handle = nameHash(handleName(car.group, car.slot));
    return { ...customColours(garage.profile?.modparts?.bytes, car.hash, handle), ...customColours(garage.profile?.modparts2?.bytes, car.hash, handle) };
  }, [car?.hash, car?.key, garage.profile?.modparts, garage.profile?.modparts2]);

  // What the car shows and the savegame gets: its colours in the savegame, the planner's own on top.
  const own = state.owns[id] ?? null;
  const colours = useMemo(() => mergeColours(custom ?? {}, own ?? {}), [custom, own]);
  const setOwns = (change) => setState((s) => ({ ...s, owns: change(s.owns) }));
  /** Sets (or with null takes away) the own colour that replaces the colour `key` in part slot `slot`. */
  const setOwn = (slot, key, value) => setOwns((all) => {
    const slots = { ...all[id], [slot]: { ...all[id]?.[slot], [key]: value } };
    if (value === undefined) {
      delete slots[slot][key];
      if (!Object.keys(slots[slot]).length) delete slots[slot];
    }
    const { [id]: gone, ...rest } = all;
    return Object.keys(slots).length ? { ...rest, [id]: slots } : rest;
  });
  /** Forgets the colours set in the planner for this car; those of the savegame stay. */
  const clearOwn = () => setOwns(({ [id]: gone, ...rest }) => rest);
  /** Takes over colours of a plan or design, onto the car `target` (the one on screen if left out). */
  const takeOwn = (list, target = id) => {
    const taken = ownFromList(list);
    if (Object.keys(taken).length) setOwns((all) => ({ ...all, [target]: taken }));
  };

  const put = (next) => {
    if (car) setSavedDrafts((all) => ({ ...all, [id]: next }));
    else setState((s) => ({ ...s, drafts: { ...s.drafts, [carId]: diffOf(next, planner.stock) } }));
  };
  const steps = history[id] ?? { past: [], future: [] };
  const setKeys = (next) => {
    if (next.every((k, i) => k === keys[i])) return;
    setHistory((all) => ({ ...all, [id]: { past: [...steps.past.slice(-49), keys], future: [] } }));
    setNotice(null);
    put(next);
  };
  const undo = () => {
    if (!steps.past.length) return;
    setHistory((all) => ({ ...all, [id]: { past: steps.past.slice(0, -1), future: [keys, ...steps.future] } }));
    put(steps.past.at(-1));
  };
  const redo = () => {
    if (!steps.future.length) return;
    setHistory((all) => ({ ...all, [id]: { past: [...steps.past, keys], future: steps.future.slice(1) } }));
    put(steps.future[0]);
  };

  const pickCar = (value) => {
    setNotice(null);
    if (value.startsWith('save:')) return setSaved({ path: garage.profile.path, key: value.slice(5) });
    setSaved(null);
    setState((s) => ({ ...s, carId: value }));
  };

  /** Something is set up that a newly opened savegame would sit next to: a changed car, or a changed car of the savegame. */
  const hasWork = Object.values(state.drafts).some((diff) => Object.keys(diff).length > 0)
    || Object.keys(state.owns).length > 0
    || (garage.file?.save.profiles ?? []).some((p) => p.cars.some((c) => savedDrafts[`${p.path}|${c.key}|${c.hash}`]?.some((k, i) => k !== c.keys[i])));
  /** Clears what is set up, car by car and in the savegame; saved plans stay. */
  const reset = () => {
    setState((s) => ({ ...s, drafts: {}, savedDrafts: {}, saved: null, owns: {} }));
    setHistory({});
    setNotice(null);
  };

  const savePlan = (name) => {
    const list = ownToList(colours);
    setState((s) => ({ ...s, plans: [{ id: `${Date.now()}`, name, carId, diff: diffOf(keys, planner.stock), ...(list.length && { own: list }) }, ...s.plans].slice(0, 60) }));
  };
  const deletePlan = (planId) => setState((s) => ({ ...s, plans: s.plans.filter((p) => p.id !== planId) }));
  /** Puts a saved plan on the car on screen; a plan of another car is moved over as far as it fits. */
  const loadPlan = (plan) => {
    const from = openPlanner(planners, stock, plan.carId, offer);
    const planned = withDiff(from.stock, plan.diff);
    takeOwn(plan.own);
    if (plan.carId === carId) return setKeys(planned);
    const moved = transfer(from, planned, planner);
    setKeys(moved.keys);
    setNotice(moved.missing ? ['planner.movedPartly', { n: moved.missing }] : ['planner.moved']);
  };
  /** Takes the look to another car and shows it there. */
  const copyTo = (target) => {
    const to = openPlanner(planners, stock, target, offer);
    const moved = transfer(planner, keys, to);
    setSaved(null);
    setState((s) => ({ ...s, carId: target, drafts: { ...s.drafts, [target]: diffOf(moved.keys, to.stock) } }));
    takeOwn(ownToList(colours), target);
    setNotice(moved.missing ? ['planner.movedPartly', { n: moved.missing }] : ['planner.moved']);
  };

  /**
   * Takes over a shared design: onto the car on screen if it is that model, else onto a new one. It is
   * also kept among the plans, and Undo brings back what was there.
   */
  const importDesign = (text) => {
    const design = readDesign(text, planners, stock, offer);
    if (!design) {
      setNotice(['planner.badDesign']);
      return false;
    }
    const target = openPlanner(planners, stock, design.carId, offer);
    takeOwn(ownToList(design.own), design.carId === carId ? id : design.carId);
    if (design.carId === carId) setKeys(applyDesign(keys, design.keys));
    else {
      const before = withDiff(target.stock, state.drafts[design.carId]);
      setHistory((all) => ({ ...all, [design.carId]: { past: [...(all[design.carId]?.past ?? []).slice(-49), before], future: [] } }));
      setSaved(null);
      setState((s) => ({ ...s, carId: design.carId, drafts: { ...s.drafts, [design.carId]: diffOf(design.keys, target.stock) } }));
    }
    const plan = { id: `${Date.now()}`, name: design.name, carId: design.carId, diff: diffOf(design.keys, target.stock), ...(design.author && { author: design.author }) };
    setState((s) => ({ ...s, plans: [plan, ...s.plans].slice(0, 60) }));
    const name = [design.name, design.author].filter(Boolean).join(' · ');
    setNotice(design.missing ? ['planner.importedPartly', { name, n: design.missing }] : ['planner.imported', { name }]);
    return true;
  };
  const exportDesign = (name) => writeDesign(planner, keys, name, state.author, colours);
  const setAuthor = (value) => setState((s) => ({ ...s, author: value.slice(0, 40) }));
  const setRandom = (change) => setState((s) => ({ ...s, random: cleanSettings({ ...s.random, ...change }) }));
  /** Throws a new look, for one category or the whole car. Undo takes it back. */
  const randomize = (only) => {
    setKeys(randomLook(planner, keys, only, Math.random, state.random));
    setThrown((n) => n + 1);
  };

  /** Writes the look into a slot of the savegame's garage; `done` is the garage's message about it. */
  const write = (slot, unlock, done) => {
    const put = intoSlot(slot, carId, planner.stock, keys);
    const failed = garage.putLook(put.target, put.keys, { unlock, own: cleanOwn(own, true) }, done);
    if (failed) return setNotice(failed);
    const { path } = garage.profile;
    // Older unwritten looks and undo steps of what was in that slot would cover the new look.
    const stale = (entry) => entry.startsWith(`${path}|${slot.key}|`);
    setSavedDrafts((all) => Object.fromEntries(Object.entries(all).filter(([entry]) => !stale(entry) && !(car?.key === slot.key && entry === id))));
    if (car?.key !== slot.key) setHistory((all) => Object.fromEntries(Object.entries(all).filter(([entry]) => !stale(entry))));
    // The own colours now live in the savegame.
    setOwns((all) => Object.fromEntries(Object.entries(all).filter(([entry]) => entry !== id && !stale(entry))));
    // From now on the car in that slot is the one being planned.
    setSaved({ path, key: slot.key });
    // The garage's own message under the top bar says that it worked.
    setNotice(null);
  };

  /** Opens the folder the player just chose; without a savegame the next thing to ask for is one. */
  const openFolder = async (make, handle) => {
    try {
      setFolder(await make());
      setFolderError(false);
      if (!garage.file) setOfferSave(true);
      if (handle) {
        rememberFolder(handle);
        setRemembered(handle);
      }
    } catch {
      setFolderError(true);
    }
  };
  const pickFolder = async () => {
    try {
      const handle = await window.showDirectoryPicker({ id: 'nfsu2', mode: 'read' });
      await openFolder(() => fromHandle(handle), handle);
    } catch (error) {
      if (error.name !== 'AbortError') setFolderError(true);
    }
  };
  const reconnect = async () => {
    if ((await remembered.requestPermission({ mode: 'read' })) !== 'granted') return;
    await openFolder(() => fromHandle(remembered), remembered);
  };
  const closeFolder = () => {
    setFolder(null);
    setRemembered(null);
    forgetFolder();
  };

  return {
    data: planners, planner, carId, keys, original, setKeys, undo, redo,
    canUndo: steps.past.length > 0, canRedo: steps.future.length > 0,
    car, saveCars, slots: garage.profile?.slots ?? [], pickCar, write, hasWork, reset, custom: colours, fromSave: custom, own, setOwn, clearOwn,
    offerSave: offerSave && !garage.file,
    /** Ends the question for a savegame; `loaded` says that one was opened through it. */
    endOffer: (loaded) => {
      setOfferSave(false);
      if (loaded) setNotice(['planner.saveLoaded']);
    },
    plans: state.plans, savePlan, deletePlan, loadPlan, copyTo, exportDesign, importDesign, author: state.author, setAuthor, randomize, thrown, random: state.random, setRandom,
    folder, remembered, folderError, checking, pickFolder, reconnect, closeFolder,
    pickFiles: (files) => openFolder(() => fromFiles(files)),
    category, setCategory,
    itemId: itemIds[category] ?? null,
    setItemId: (value) => setItemIds((all) => ({ ...all, [category]: value })),
    /** Opens an item in its category. */
    jump: (to, item) => {
      setCategory(to);
      setItemIds((all) => ({ ...all, [to]: item }));
    },
    notice,
  };
}
