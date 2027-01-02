import { useState } from 'react';
import { Link } from 'react-router-dom';
import { citizenApi } from '../api/citizenApi';
import { ErrorNotice } from './CatalogFeedback';
import { TYPE_LABELS } from './catalogLabels';

export default function ApplicationForm({ property }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState(null);

  async function submit(event) {
    event.preventDefault();
    const { message, document } = event.currentTarget.elements;
    const file = document.files[0];
    setBusy(true);
    setError('');
    try {
      const application = await citizenApi.apply({ property: property._id, type: property.type, message: message.value });
      // The application exists from here on, so a failed upload must not invite a second submission.
      let uploadError = '';
      if (file) await citizenApi.attach(application._id, file).catch(e => { uploadError = e.message; });
      setResult({ uploadError });
    } catch (e) { setError(e.message); }
    finally { setBusy(false); }
  }

  if (result) return <div className={'notice' + (result.uploadError ? ' error' : ' success')} role="status">
    Application submitted.{result.uploadError && ' The document was not attached: ' + result.uploadError}
    {' '}<Link to="/applications">{result.uploadError ? 'Add it in My applications' : 'Track it in My applications'}</Link>
  </div>;

  return <form className="panel" onSubmit={submit}>
    <div className="panel-heading"><h2>Apply for this property</h2><span className="muted">{TYPE_LABELS[property.type]}</span></div>
    <fieldset className="form-body plain" disabled={busy}>
      <label>Message<textarea name="message" required maxLength={2000} rows={5} placeholder="How do you plan to use the property?"/></label>
      <label>Document (optional PDF, up to 10 MB)<input name="document" type="file" accept="application/pdf"/></label>
      <ErrorNotice error={error}/>
      <div className="form-actions"><button>{busy ? 'Submitting…' : 'Submit application'}</button></div>
    </fieldset>
  </form>;
}
