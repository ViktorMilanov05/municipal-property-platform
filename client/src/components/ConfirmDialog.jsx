import { useEffect, useId, useRef } from 'react';

export default function ConfirmDialog({ title, message, confirmLabel, onConfirm, onCancel }) {
  const dialog = useRef(null);
  const titleId = useId();
  const messageId = useId();
  const cancelButton = useRef(null);

  useEffect(() => {
    const element = dialog.current;
    element.showModal();
    cancelButton.current.focus();
    return () => element.close();
  }, []);

  return (
    <dialog
      ref={dialog}
      className="confirm-dialog"
      aria-labelledby={titleId}
      aria-describedby={messageId}
      onCancel={e => { e.preventDefault(); onCancel(); }}
    >
      <h2 id={titleId}>{title}</h2>
      <p id={messageId}>{message}</p>
      <div className="confirm-actions">
        <button ref={cancelButton} type="button" className="secondary" onClick={onCancel}>Cancel</button>
        <button type="button" className="confirm-danger" onClick={onConfirm}>{confirmLabel}</button>
      </div>
    </dialog>
  );
}
