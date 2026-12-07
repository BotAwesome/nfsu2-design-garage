import { useRef } from 'react';
import { useI18n } from '../../i18n/react.js';
import { canPickFolder } from '../../planner/game/files.js';
import Glyph from '../Glyph.jsx';
import { Window } from '../kit.jsx';
import { useRevived } from '../version.js';

/**
 * In front of the planner until the player's own game folder is open: every car, part and paint comes
 * from it, so without it there is nothing to plan.
 */
export default function FolderGate({ state }) {
  const { t } = useI18n();
  const revived = useRevived();
  const input = useRef(null);
  const pick = () => (canPickFolder() ? state.pickFolder() : input.current.click());

  return (
    <div className="mx-auto grid w-full max-w-2xl content-start pt-[8vh]">
      <Window title={t('planner.gate.title')}>
        <div className="grid gap-4">
          <p className="m-0">{t(revived ? 'planner.gate.textRevived' : 'planner.gate.text')}</p>
          {state.checking
            ? <p className="m-0 text-lime italic" role="status">{t('planner.gate.checking')}</p>
            : (
              <div className="flex flex-wrap gap-2">
                {state.remembered && <button type="button" className="gbtn gbtn-run gbtn-big" onClick={state.reconnect}><Glyph name="cube" /> {t('planner.gate.again', { folder: state.remembered.name })}</button>}
                <button type="button" className={`gbtn gbtn-big ${state.remembered ? '' : 'gbtn-run'}`} onClick={pick}><Glyph name="folder" /> {t('planner.gate.pick')}</button>
                <a className="gbtn gbtn-big" href="#garage"><Glyph name="editor" /> {t('planner.gate.toEditor')}</a>
              </div>
            )}
          <p className="m-0 text-sm text-soft italic">{t('planner.folderHint')}</p>
          {state.folderError && <p className="m-0 text-amber" role="alert">{t('planner.wrongFolder')}</p>}
        </div>
      </Window>
      <input ref={input} type="file" webkitdirectory="" className="sr-only" tabIndex={-1} aria-label={t('planner.gate.pick')} onChange={(e) => { if (e.target.files.length) state.pickFiles(e.target.files); }} />
    </div>
  );
}
