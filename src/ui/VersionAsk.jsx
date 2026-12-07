import { useRef, useState } from 'react';
import { useI18n } from '../i18n/react.js';
import Glyph from './Glyph.jsx';
import Modal, { autofocus } from './Modal.jsx';

const SEEN = 'nfsu2-design-welcome';

/** Without storage (some browsers on a file from disk) the intro shows on every visit. */
function wasSeen() {
  try {
    return localStorage.getItem(SEEN) !== null;
  } catch {
    return false;
  }
}

/**
 * Asked once at the first visit: the PC game or Underground 2 Revived, under a short word on what the
 * tool does (left out for whoever has seen that before). Escape takes Revived, where most players are.
 */
export default function VersionAsk({ onPick }) {
  const { t } = useI18n();
  const done = useRef(false);
  const [intro] = useState(() => !wasSeen());
  const pick = (version) => {
    done.current = true;
    try {
      localStorage.setItem(SEEN, '1');
    } catch {
      // Nothing to remember it with.
    }
    onPick(version);
  };
  const points = [['car', t('welcome.parts')], ['paint', t('welcome.look')], ['cube', t('welcome.files')], ['editor', t('welcome.save')]];

  return (
    <Modal title={t(intro ? 'welcome.title' : 'version.title')} onClose={() => !done.current && pick('revived')}>
      {intro && (
        <ul className="m-0 mb-4 grid list-none gap-3 p-0">
          {points.map(([glyph, text]) => (
            <li key={glyph} className="flex items-center gap-3">
              <Glyph name={glyph} className="text-2xl text-lime" />
              <span>{text}</span>
            </li>
          ))}
        </ul>
      )}
      {intro && <h2 className="subtitle m-0 mb-1">{t('version.title')}</h2>}
      <p className="mt-0 mb-4 text-soft italic">{t('version.text')}</p>
      <form method="dialog" className="grid gap-3">
        {['revived', 'original'].map((v) => (
          <button key={v} className="gbtn grid justify-items-start gap-1 px-4 py-3 text-left" ref={v === 'revived' ? autofocus : undefined} onClick={() => pick(v)}>
            <strong className="text-lg">{t(`version.${v}`)}</strong>
            <span className="text-sm font-normal text-balance text-soft">{t(`version.${v}Hint`)}</span>
          </button>
        ))}
      </form>
    </Modal>
  );
}
