import { useEffect } from 'react';
import { useI18n } from '../i18n/react.js';
import Modal, { autofocus } from './Modal.jsx';
import Glyph from './Glyph.jsx';

/**
 * Writes the opened savegame. It sits in the top bar, so it is in reach from every page, and the planner
 * asks it to save right after it put a look into the garage (`garage.askSave`).
 */
export default function SaveButton({ garage }) {
  const { t } = useI18n();
  const { file, saving } = garage;
  // A file the browser cannot write is handed back as a download, without asking.
  useEffect(() => {
    if (saving && file && !file.handle) {
      garage.endSave();
      garage.store('download');
    }
  }, [saving]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!file) return null;

  return (
    <>
      <button type="button" className="gbtn gbtn-run max-md:px-3" disabled={!garage.unsaved} title={t('garage.save')} onClick={garage.askSave}><Glyph name="save" /> {t('garage.saveShort')}</button>
      {saving && file.handle && (
        <Modal title={t('garage.confirmTitle', { file: file.save.fileName })} onClose={garage.endSave}>
          <p className="text-sm italic">{t('garage.confirmText')}</p>
          <form method="dialog" className="flex flex-wrap justify-end gap-2">
            <button className="gbtn" ref={autofocus}>{t('garage.cancel')}</button>
            <button className="gbtn" onClick={() => garage.store('download')}>{t('garage.confirmDownload')}</button>
            <button className="gbtn gbtn-run" onClick={() => garage.store('write')}>{t('garage.confirmWrite')}</button>
          </form>
        </Modal>
      )}
    </>
  );
}
