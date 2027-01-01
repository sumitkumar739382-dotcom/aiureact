import { useEffect, useState, type FormEvent } from 'react';
import { useApp } from '../context/AppContext';
import { submitBugReport } from '../services/api';
import { Modal } from './ui';

export function BugReportModal({
  open,
  onClose,
  currentPath,
}: {
  open: boolean;
  onClose: () => void;
  currentPath: string;
}) {
  const { showToast } = useApp();
  const [summary, setSummary] = useState('');
  const [description, setDescription] = useState('');
  const [pageUrl, setPageUrl] = useState(currentPath || '/');
  const [reporterName, setReporterName] = useState('');
  const [reporterContact, setReporterContact] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (open) {
      setPageUrl(currentPath || '/');
      setError('');
    }
  }, [open, currentPath]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (submitting) return;

    const cleanSummary = summary.trim();
    const cleanDesc = description.trim();
    if (cleanSummary.length < 3) {
      setError('Please enter a short summary (at least 3 characters).');
      return;
    }
    if (cleanDesc.length < 10) {
      setError('Please describe what went wrong (at least 10 characters).');
      return;
    }

    setSubmitting(true);
    setError('');
    try {
      const deviceInfo =
        typeof navigator !== 'undefined' && navigator.userAgent
          ? navigator.userAgent.slice(0, 300)
          : '';
      await submitBugReport({
        summary: cleanSummary,
        description: cleanDesc,
        pageUrl: pageUrl.trim() || '/',
        reporterName: reporterName.trim(),
        reporterContact: reporterContact.trim(),
        deviceInfo,
      });
      setSummary('');
      setDescription('');
      setReporterName('');
      setReporterContact('');
      showToast('Bug report submitted. Thank you for helping improve the site!', 'success');
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not submit bug report right now.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal open={open} title="Report a Bug" onClose={onClose}>
      <form className="stack-sm" onSubmit={handleSubmit} noValidate>
        <p className="m-0 text-xs muted-text">
          Found something broken or looking wrong? Share the details below — our team will review it.
        </p>

        <div className="field-group">
          <label htmlFor="bug-summary" className="field-label">
            Summary <span aria-hidden="true">*</span>
          </label>
          <input
            id="bug-summary"
            type="text"
            className="input-field"
            placeholder="e.g., Venue map not loading on mobile"
            value={summary}
            onChange={(e) => setSummary(e.target.value)}
            maxLength={120}
            required
          />
        </div>

        <div className="field-group">
          <label htmlFor="bug-description" className="field-label">
            What went wrong? <span aria-hidden="true">*</span>
          </label>
          <textarea
            id="bug-description"
            className="input-field"
            rows={4}
            placeholder="Describe the issue and steps to reproduce it..."
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            maxLength={1500}
            required
          />
        </div>

        <div className="field-group">
          <label htmlFor="bug-page" className="field-label">
            Page URL
          </label>
          <input
            id="bug-page"
            type="text"
            className="input-field"
            placeholder="/events"
            value={pageUrl}
            onChange={(e) => setPageUrl(e.target.value)}
            maxLength={300}
          />
        </div>

        <div className="field-group">
          <label htmlFor="bug-name" className="field-label">
            Your Name (optional)
          </label>
          <input
            id="bug-name"
            type="text"
            className="input-field"
            placeholder="Your name"
            value={reporterName}
            onChange={(e) => setReporterName(e.target.value)}
            maxLength={80}
          />
        </div>

        <div className="field-group">
          <label htmlFor="bug-contact" className="field-label">
            Email or Phone (optional)
          </label>
          <input
            id="bug-contact"
            type="text"
            className="input-field"
            placeholder="Email or phone number for follow-up"
            value={reporterContact}
            onChange={(e) => setReporterContact(e.target.value)}
            maxLength={120}
          />
        </div>

        {error ? (
          <p className="field-error m-0" role="alert">
            {error}
          </p>
        ) : null}

        <div className="row-wrap">
          <button type="submit" className="btn btn-primary btn-sm" disabled={submitting}>
            {submitting ? 'Submitting…' : 'Submit Bug Report'}
          </button>
          <button type="button" className="btn btn-outline btn-sm" onClick={onClose} disabled={submitting}>
            Cancel
          </button>
        </div>
      </form>
    </Modal>
  );
}
