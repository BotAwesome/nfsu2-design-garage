import { useI18n } from '../../i18n/react.js';
import Modal, { autofocus } from '../Modal.jsx';

/** Asked before a savegame is opened while the planner holds changed cars: clear them or keep them. */
export default function ResetAsk({ onAnswer }) {
  const { t } = useI18n();
  // Escape closes the dialog without an answer: the savegame is not opened.
  return (
    <Modal title={t('planner.resetTitle')} onClose={() => onAnswer(null)}>
      <p className="mt-0 text-sm italic">{t('planner.resetText')}</p>
      <form method="dialog" className="flex flex-wrap justify-end gap-2">
        <button type="button" className="gbtn" onClick={() => onAnswer('reset')}>{t('planner.resetYes')}</button>
        <button type="button" className="gbtn gbtn-run" ref={autofocus} onClick={() => onAnswer('keep')}>{t('planner.resetKeep')}</button>
      </form>
    </Modal>
  );
}
