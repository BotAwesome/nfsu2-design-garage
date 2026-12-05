import { useEffect, useMemo, useState } from 'react';
import game from './data/game.json';
import { createI18n } from './i18n/index.js';
import { I18nContext, useI18n } from './i18n/react.js';
import { loadPrefs, savePrefs } from './state.js';
import MyGarage from './ui/MyGarage.jsx';
import Planner from './ui/planner/Planner.jsx';
import { usePlanner } from './ui/planner/usePlanner.js';
import TopBar from './ui/TopBar.jsx';
import Welcome from './ui/Welcome.jsx';
import { useGarage } from './ui/useGarage.js';
import { usePage } from './ui/usePage.js';

const PAGES = ['planner', 'garage'];

function Garage({ prefs, onPrefs }) {
  const { t } = useI18n();
  const garage = useGarage(game);
  const planner = usePlanner(garage);
  const page = usePage(PAGES);
  /** From the savegame editor straight to that car in the planner. */
  const design = (key) => {
    planner.pickCar(`save:${key}`);
    location.hash = 'planner';
  };

  const content = {
    planner: () => <Planner game={game} garage={garage} state={planner} />,
    garage: () => <div className={garage.file ? 'grid' : 'mx-auto grid w-full max-w-3xl'}><MyGarage game={game} garage={garage} onDesign={design} /></div>,
  };
  // The planner fills the window instead of growing below it (planner.css).
  const fit = page === 'planner';

  return (
    <div className={`page mx-auto max-w-[120rem] ${fit ? 'page-fit' : ''}`}>
      <TopBar prefs={prefs} onPrefs={onPrefs} pages={PAGES} page={page} garage={garage} />
      <div className="page-body mt-3 grid grid-cols-1 items-start gap-3">
        <main className="@container grid min-w-0 gap-3">{content[page]()}</main>
      </div>
      {!fit && <footer className="px-2 py-4 text-center text-xs text-soft italic">{t('footer.source')}</footer>}
      <Welcome />
    </div>
  );
}

export default function App() {
  const [prefs, setPrefs] = useState(loadPrefs);
  const i18n = useMemo(() => createI18n(prefs.lang, prefs.units), [prefs.lang, prefs.units]);

  useEffect(() => {
    savePrefs(prefs);
    document.documentElement.lang = prefs.lang;
  }, [prefs]);

  return (
    <I18nContext value={i18n}>
      <Garage prefs={prefs} onPrefs={(patch) => setPrefs((p) => ({ ...p, ...patch }))} />
    </I18nContext>
  );
}
