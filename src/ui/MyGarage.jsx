import { useRef } from 'react';
import { useI18n } from '../i18n/react.js';
import AdvancedPanel from './AdvancedPanel.jsx';
import CareerPanel from './CareerPanel.jsx';
import GarageSlots from './GarageSlots.jsx';
import { Window } from './kit.jsx';
import Glyph from './Glyph.jsx';
import { pickSave } from './pickSave.js';
import { useRevived } from './version.js';

/** The savegame screen: open a file, pick one of your cars, save it back. */
/** `onDesign(key)` opens a car of the savegame in the planner. */
export default function MyGarage({ game, garage, onDesign }) {
  const { t, num } = useI18n();
  const revived = useRevived();
  const input = useRef(null);
  const { file, profile } = garage;

  const choose = () => pickSave(garage, input.current);

  return (
    <Window title={t('garage.title')}>
      <div
        className="sheet grid gap-3"
      >
        <input
          ref={input}
          type="file"
          className="sr-only"
          tabIndex={-1}
          aria-label={t('garage.open')}
          onChange={(e) => { const [blob] = e.target.files; if (blob) garage.open(blob); e.target.value = ''; }}
        />
        {!file ? (
          <>
            <button type="button" className="gbtn gbtn-big" onClick={choose}><Glyph name="folder" /> {t('garage.open')}</button>
            <p className="m-0 text-center text-sm text-soft italic">{t(revived ? 'garage.hintRevived' : 'garage.hint')}</p>
            {!revived && <p className="m-0 text-center text-xs text-soft italic">{t('garage.where')}</p>}
          </>
        ) : (
          <>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="m-0 text-sm text-soft italic">
                {t('garage.loaded', { file: file.save.fileName, n: num(profile.cars.length, 0) })}
                {garage.unsaved && <span className="block text-amber">{t('garage.unsaved')}</span>}
                {file.save.web && revived && <span className="block text-xs text-lime">{t('garage.web')}</span>}
                <span className="block text-xs">{t('garage.kept')}</span>
              </p>
              <div className="flex flex-wrap items-center gap-2">
                {file.save.profiles.length > 1 && (
                  <select aria-label={t('garage.profile')} value={file.profile} onChange={(e) => garage.selectProfile(Number(e.target.value))}>
                    {file.save.profiles.map((p, i) => <option key={p.path} value={i}>{p.name}</option>)}
                  </select>
                )}
                <button type="button" className="gbtn text-sm" disabled={!garage.unsaved} onClick={garage.discard}><Glyph name="undo" /> {t('garage.discard')}</button>
                <button type="button" className="gbtn text-sm" onClick={garage.close}>{t('garage.close')}</button>
              </div>
            </div>
            {profile.garage && !profile.garage.linked && (
              <div className="cell grid gap-2 p-3">
                <p className="m-0 font-semibold text-amber italic">{t('garage.staleTitle')}</p>
                <p className="m-0 text-sm italic">{t('garage.staleText')}</p>
                <button type="button" className="gbtn justify-self-start" onClick={() => garage.relink(['garage.done.relinked'])}><Glyph name="link" /> {t('garage.relink')}</button>
              </div>
            )}
            <div className="grid grid-cols-1 items-start gap-3 @7xl:grid-cols-[minmax(0,1fr)_26rem] @7xl:grid-rows-[auto_1fr]">
              <GarageSlots key={profile.path} game={game} garage={garage} onDesign={onDesign} />
              <div className="@container @7xl:col-start-1 @7xl:row-start-2">
                <CareerPanel key={profile.path + ' career'} garage={garage} />
              </div>
            </div>
            <AdvancedPanel garage={garage} />
          </>
        )}
      </div>
    </Window>
  );
}
