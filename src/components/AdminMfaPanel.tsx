import { ShieldCheck, Trash2 } from 'lucide-react';
import { useState } from 'react';
import {
  enrollStaffTotp,
  unenrollStaffTotp,
  verifyStaffTotp,
  type MfaEnrollmentResult,
  type MfaStatus,
  type StoredSession,
} from '../services/api';
import { PageTopBar } from './ui';

export function AdminMfaChallenge({
  accessToken,
  factorId,
  onVerified,
  onSignOut,
}: {
  accessToken: string;
  factorId: string;
  onVerified: (session: StoredSession) => void;
  onSignOut: () => void;
}) {
  const [code, setCode] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    setError('');
    setSubmitting(true);
    try {
      const upgraded = await verifyStaffTotp(accessToken, factorId, code);
      onVerified(upgraded);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Invalid verification code.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="admin-login-shell stack-md">
      <PageTopBar title="Two-Factor Verification" showBack={false} />
      <form className="fest-card fest-card-pad stack-sm" onSubmit={handleSubmit}>
        <p className="m-0 text-sm muted-text">
          Enter the 6-digit code from your authenticator app to unlock the Super Admin portal.
        </p>
        <div className="field-group">
          <label htmlFor="mfa-verify-code" className="field-label">
            Authenticator Code
          </label>
          <input
            id="mfa-verify-code"
            type="text"
            inputMode="numeric"
            pattern="[0-9]{6}"
            maxLength={6}
            autoComplete="one-time-code"
            className="input-field"
            placeholder="000000"
            value={code}
            onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
            required
          />
        </div>
        {error ? (
          <div className="field-error" role="alert">
            {error}
          </div>
        ) : null}
        <div className="row-wrap">
          <button
            type="submit"
            className={submitting ? 'btn btn-primary btn-loading' : 'btn btn-primary'}
            disabled={submitting || code.length !== 6}
          >
            {submitting ? 'Verifying…' : 'Verify & Continue'}
          </button>
          <button type="button" className="btn btn-outline" onClick={onSignOut}>
            Sign Out
          </button>
        </div>
      </form>
    </div>
  );
}

export function AdminMfaSetupCard({
  accessToken,
  status,
  onStatusChange,
  onSessionUpgraded,
  onClose,
}: {
  accessToken: string;
  status: MfaStatus | null;
  onStatusChange: (next: MfaStatus) => void;
  onSessionUpgraded: (session: StoredSession) => void;
  onClose: () => void;
}) {
  const [enrollment, setEnrollment] = useState<MfaEnrollmentResult | null>(null);
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const verifiedFactors = (status?.factors || []).filter((f) => f.status === 'verified');
  const unverifiedFactors = (status?.factors || []).filter((f) => f.status === 'unverified');

  const handleStartEnroll = async () => {
    if (busy) return;
    setError('');
    setBusy(true);
    try {
      for (const stale of unverifiedFactors) {
        await unenrollStaffTotp(accessToken, stale.id).catch(() => {});
      }
      const created = await enrollStaffTotp(accessToken);
      setEnrollment(created);
      setCode('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not start MFA enrollment.');
    } finally {
      setBusy(false);
    }
  };

  const handleConfirmEnroll = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!enrollment || busy) return;
    setError('');
    setBusy(true);
    try {
      const upgraded = await verifyStaffTotp(accessToken, enrollment.factorId, code);
      onSessionUpgraded(upgraded);
      onStatusChange({
        aal: 'aal2',
        factors: [
          ...verifiedFactors,
          { id: enrollment.factorId, friendlyName: 'KYM Admin Authenticator', status: 'verified' },
        ],
      });
      setEnrollment(null);
      setCode('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Verification failed.');
    } finally {
      setBusy(false);
    }
  };

  const handleDisable = async (factorId: string) => {
    if (busy) return;
    setError('');
    setBusy(true);
    try {
      await unenrollStaffTotp(accessToken, factorId);
      onStatusChange({
        aal: status?.aal || 'aal1',
        factors: (status?.factors || []).filter((f) => f.id !== factorId),
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not disable 2FA right now.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fest-card fest-card-pad stack-sm">
      <div className="row-between-wrap">
        <h2 className="card-heading m-0 row-wrap">
          <ShieldCheck size={18} aria-hidden="true" />
          Two-Factor Authentication (TOTP MFA)
        </h2>
        <span className={verifiedFactors.length > 0 ? 'pill pill-primary' : 'pill pill-saffron-solid'}>
          {verifiedFactors.length > 0 ? `Enabled (${status?.aal || 'aal1'})` : 'Not Enabled'}
        </span>
      </div>

      {verifiedFactors.length > 0 ? (
        <div className="stack-xs">
          <p className="m-0 text-sm muted-text">
            Your Super Admin account requires a 6-digit authenticator code on every new sign-in.
          </p>
          {verifiedFactors.map((f) => (
            <div key={f.id} className="row-between-wrap">
              <span className="text-sm">{f.friendlyName}</span>
              <button
                type="button"
                className="btn btn-outline btn-sm"
                disabled={busy || status?.aal !== 'aal2'}
                onClick={() => void handleDisable(f.id)}
              >
                <Trash2 size={14} aria-hidden="true" />
                Remove
              </button>
            </div>
          ))}
        </div>
      ) : enrollment ? (
        <form className="stack-sm" onSubmit={handleConfirmEnroll}>
          <p className="m-0 text-sm muted-text">
            Scan this QR code with Google Authenticator, Authy, 1Password, or Microsoft Authenticator, then enter the 6-digit code below.
          </p>
          {enrollment.qrCode ? (
            <div>
              <img src={enrollment.qrCode} alt="TOTP Authenticator QR Code" width={180} height={180} />
            </div>
          ) : null}
          <div className="text-xs muted-text">
            Manual setup key: <code>{enrollment.secret}</code>
          </div>
          <div className="field-group">
            <label htmlFor="mfa-enroll-code" className="field-label">
              6-Digit Verification Code
            </label>
            <input
              id="mfa-enroll-code"
              type="text"
              inputMode="numeric"
              pattern="[0-9]{6}"
              maxLength={6}
              autoComplete="one-time-code"
              className="input-field"
              placeholder="000000"
              value={code}
              onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
              required
            />
          </div>
          <div className="row-wrap">
            <button type="submit" className="btn btn-primary btn-sm" disabled={busy || code.length !== 6}>
              {busy ? 'Activating…' : 'Verify & Enable 2FA'}
            </button>
            <button
              type="button"
              className="btn btn-outline btn-sm"
              disabled={busy}
              onClick={() => {
                setEnrollment(null);
                setCode('');
              }}
            >
              Cancel
            </button>
          </div>
        </form>
      ) : (
        <div className="stack-xs">
          <p className="m-0 text-sm muted-text">
            Protect this Super Admin account with an authenticator app (TOTP). Required in addition to your password after setup.
          </p>
          <div>
            <button type="button" className="btn btn-primary btn-sm" disabled={busy} onClick={() => void handleStartEnroll()}>
              {busy ? 'Preparing…' : 'Set Up Authenticator App'}
            </button>
          </div>
        </div>
      )}

      {error ? (
        <div className="field-error" role="alert">
          {error}
        </div>
      ) : null}

      <div>
        <button type="button" className="btn btn-outline btn-sm" onClick={onClose}>
          Close
        </button>
      </div>
    </div>
  );
}
