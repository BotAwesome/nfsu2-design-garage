import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import game from './data/game.json';
import { createI18n } from './i18n/index.js';
import { I18nContext, useI18n } from './i18n/react.js';
import { loadPrefs, savePrefs } from './state.js';
import MyGarage from './ui/MyGarage.jsx';
import Planner from './ui/planner/Planner.jsx';
import ResetAsk from './ui/planner/ResetAsk.jsx';
import { usePlanner } from './ui/planner/usePlanner.js';
import TopBar from './ui/TopBar.jsx';
import VersionAsk from './ui/VersionAsk.jsx';
import { VersionContext } from './ui/version.js';
import { useGarage } from './ui/useGarage.js';
import { usePage } from './ui/usePage.js';

const PAGES = ['planner', 'garage'];

function Garage({ prefs, onPrefs }) {
  const { t } = useI18n();
  const base = useGarage(game);
  const planner = usePlanner(base, { revived: prefs.version !== 'original' });
  const page = usePage(PAGES);
  // Opening a savegame while the planner holds changed cars asks first: clear them or keep them.
  const [asking, setAsking] = useState(false);
  const pending = useRef(null); // { blob, handle, resolve } of the file waiting for the answer
  const garage = {
    ...base,
    /** Answers whether the file was opened; null if the question was closed without an answer. */
    open: (blob, handle) => {
      if (!planner.hasWork) return base.open(blob, handle);
      return new Promise((resolve) => {
        pending.current = { blob, handle, resolve };
        setAsking(true);
      });
    },
  };
  // A savegame dropped anywhere on the page is opened, whatever page is showing.
  const latest = useRef(null);
  latest.current = garage.open;
  const [over, setOver] = useState(false);
  useEffect(() => {
    const hasFile = (e) => [...(e.dataTransfer?.types ?? [])].includes('Files');
    const move = (e) => { if (hasFile(e)) { e.preventDefault(); setOver(true); } };
    const leave = (e) => { if (!e.relatedTarget) setOver(false); };
    const drop = async (e) => {
      if (!hasFile(e)) return;
      e.preventDefault();
      setOver(false);
      const item = [...e.dataTransfer.items].find((i) => i.kind === 'file');
      if (!item) return;
      // Both have to be requested before the first await, or the browser drops the data.
      const blob = item.getAsFile();
      const handle = item.getAsFileSystemHandle?.();
      await latest.current(blob, await handle?.catch(() => null));
    };
    window.addEventListener('dragover', move);
    window.addEventListener('dragleave', leave);
    window.addEventListener('drop', drop);
    return () => { window.removeEventListener('dragover', move); window.removeEventListener('dragleave', leave); window.removeEventListener('drop', drop); };
  }, []);
  const answer = async (choice) => {
    const waiting = pending.current;
    if (!waiting) return;
    pending.current = null;
    setAsking(false);
    if (!choice) return waiting.resolve(null);
    const opened = await base.open(waiting.blob, waiting.handle);
    if (opened && choice === 'reset') planner.reset();
    return waiting.resolve(opened);
  };
  /** From the savegame editor straight to that car in the planner. */
  const design = (key) => {
    planner.pickCar(`save:${key}`);
    location.hash = 'planner';
  };

  const content = {
    planner: () => <Planner game={game} garage={garage} state={planner} />,
    garage: () => <div className={garage.file ? 'grid' : 'mx-auto grid w-full max-w-3xl'}><MyGarage game={game} garage={garage} onDesign={design} /></div>,
  };
  // A backup of nfsu2.xyz means the player is on Revived: switch there, whatever was chosen.
  const web = !!base.file?.save.web;
  useEffect(() => {
    if (web) onPrefs({ version: 'revived' });
  }, [web, onPrefs]);
  // The planner fills the window instead of growing below it (planner.css).
  const fit = page === 'planner';

  return (
    <div className={`page mx-auto max-w-[120rem] ${fit ? 'page-fit' : ''} ${over ? 'outline-2 -outline-offset-2 outline-lime outline-dashed' : ''}`}>
      <TopBar prefs={prefs} onPrefs={onPrefs} pages={PAGES} page={page} garage={garage} />
      <div className="page-body mt-3 grid grid-cols-1 items-start gap-3">
        <main className="@container grid min-w-0 gap-3">{content[page]()}</main>
      </div>
      {!fit && <footer className="px-2 py-4 text-center text-xs text-soft italic">{t('footer.source')}</footer>}
      {!prefs.version && <VersionAsk onPick={(version) => onPrefs({ version })} />}
      {asking && <ResetAsk onAnswer={answer} />}
    </div>
  );
}

export default function App() {
  const [prefs, setPrefs] = useState(loadPrefs);
  const i18n = useMemo(() => createI18n(prefs.lang, prefs.units), [prefs.lang, prefs.units]);

  const onPrefs = useCallback((patch) => setPrefs((p) => ({ ...p, ...patch })), []);

  useEffect(() => {
    savePrefs(prefs);
    document.documentElement.lang = prefs.lang;
  }, [prefs]);

  return (
    <I18nContext value={i18n}>
      <VersionContext value={prefs.version ?? 'revived'}>
        <Garage prefs={prefs} onPrefs={onPrefs} />
      </VersionContext>
    </I18nContext>
  );
}
