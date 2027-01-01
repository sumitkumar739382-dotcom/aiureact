import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Check, ExternalLink, KeyRound, LogOut, Pencil, Plus, RefreshCw, Shield, Star, Trash2, Upload } from 'lucide-react';
import {
  getLockoutState,
  recordFailedLogin,
  resetLoginLockout,
  useApp,
} from '../context/AppContext';
import {
  adminCreateNotice,
  adminCreateStaffAccount,
  adminDeleteBugReport,
  adminDeleteContact,
  adminDeleteDailyBite,
  adminDeleteEvent,
  adminDeleteHelpQuery,
  adminDeleteLostFound,
  adminDeleteNotice,
  adminDeleteStaffAccount,
  adminFetchAuditLog,
  adminFetchBugReports,
  adminFetchGalleryRows,
  adminFetchHelpQueries,
  adminFetchLostFound,
  adminFetchOverviewCounts,
  adminFetchPerformanceLabels,
  adminFetchStaff,
  adminResetStaffPassword,
  adminSaveContact,
  adminSaveDailyBite,
  adminSaveDriveUrl,
  adminSaveEvent,
  adminSaveYouTubeLiveUrl,
  adminUpdateBugReportStatus,
  adminUpdateHelpQueryStatus,
  adminUpdateLostFoundStatus,
  adminUpdateNotice,
  adminUpdateStaffAccount,
  adminUpdateVenueStatus,
  approveGalleryImage,
  changeOwnStaffPassword,
  deleteGalleryImage,
  fetchStaffMfaStatus,
  isSupabaseConfigured,
  listAdminDrive,
  readStoredSession,
  setGalleryImageFeatured,
  signInStaff,
  translateSupabaseError,
  updateGalleryImage,
  uploadGalleryImage,
  uploadGalleryToDrive,
  type AuditLogRow,
  type AuditPerformanceLabel,
  type DriveImageItem,
  type MfaStatus,
  type StaffAccountRow,
  type StaffLostFoundItem,
} from '../services/api';
import { sendNoticePushNotification } from '../services/pushNotifications';
import type { AdminOverviewCounts, BugReportItem, GalleryItem, HelpQueryItem, Notice, StaffRole } from '../types';
import {
  EVENT_CATEGORIES,
  RoleGuard,
  extractYouTubeVideoId,
  formatDisplayDate,
  formatIsoDate,
  isStrongStaffPassword,
  safeAppsScriptUrl,
  safeTelHref,
  youtubeWatchUrl,
} from '../utils/helpers';
import { AdminLiveStatusTab } from '../components/AdminLiveStatusTab';
import { AdminMfaChallenge, AdminMfaSetupCard } from '../components/AdminMfaPanel';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { OfflineSyncPanel } from '../components/OfflineSyncPanel';
import {
  OFFLINE_SAVED_NOTICE,
  enqueueOfflineItem,
  generateClientRequestId,
  isLikelyOfflineError,
} from '../services/offlineQueue';
import { PageTopBar, ResilientImg, SectionHeader, Modal } from '../components/ui';

const TAB_LABELS: Record<string, string> = {
  live_status: 'Live Status',
  notices: 'Notices',
  daily_bites: 'Daily Bites',
  events: 'Events',
  venues: 'Venues',
  gallery: 'Gallery',
  lost_found: 'Lost & Found',
  queries: 'Queries',
  bug_reports: 'Bug Reports',
  contacts: 'Contacts',
  staff: 'Staff',
  audit: 'Audit Log',
};

const ROLE_OPTIONS: StaffRole[] = ['super_admin', 'organiser', 'tech_volunteer', 'volunteer'];
const VENUE_STATUSES = ['Open', 'In Progress', 'Crowded', 'Closed'];
const ALLOWED_IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp'];

const ROLE_LABELS: Record<string, string> = {
  super_admin: 'Super Admin',
  organiser: 'Organiser',
  tech_volunteer: 'Tech Volunteer',
  volunteer: 'Volunteer',
  developer: 'Developer',
  official: 'Official',
};

const AUDIT_ACTION_LABELS: Record<string, string> = {
  set_team_status: 'Changed team status',
  start_next_team: 'Started next team',
  reorder_performances: 'Reordered teams',
  reorder_slots: 'Reordered schedule slots',
  create_staff_account: 'Created staff account',
  reset_staff_password: 'Reset staff password',
  delete_staff_account: 'Deleted staff account',
};

const STATUS_LABELS: Record<string, string> = {
  upcoming: 'Upcoming',
  live: 'Live',
  done: 'Done',
};

function formatRoleLabel(role: string | null | undefined): string {
  if (!role) return '';
  return ROLE_LABELS[role] || role.replace(/_/g, ' ').replace(/^\w/, (c) => c.toUpperCase());
}

function formatAuditAction(action: string): string {
  const mapped = AUDIT_ACTION_LABELS[action];
  if (mapped) return mapped;
  const cleaned = action.replace(/_/g, ' ').trim();
  return cleaned ? cleaned.charAt(0).toUpperCase() + cleaned.slice(1) : 'Unknown action';
}

function formatStatusLabel(status: unknown): string {
  const key = String(status || '').trim().toLowerCase();
  if (!key) return '';
  return STATUS_LABELS[key] || key.charAt(0).toUpperCase() + key.slice(1);
}

function shortAuditId(id: string): string {
  return id.slice(0, 8);
}

export function AdminPage() {
  const {
    staff,
    accessToken,
    setStaffSession,
    logoutStaff,
    notices,
    dailyBites,
    events,
    venues,
    emergencyContacts,
    driveUrl,
    youtubeLiveUrl,
    setYoutubeLiveUrl,
    refreshRemoteData,
    isOnline,
    showToast,
    prefs,
    s,
    route,
  } = useApp();

  const configured = isSupabaseConfigured();

  // Sign-in form
  const [userIdInput, setUserIdInput] = useState('');
  const [passwordInput, setPasswordInput] = useState('');
  const [signingIn, setSigningIn] = useState(false);
  const [loginError, setLoginError] = useState('');

  // Own password change (forced or optional)
  const [newOwnPw, setNewOwnPw] = useState('');
  const [confirmOwnPw, setConfirmOwnPw] = useState('');
  const [pwModalOpen, setPwModalOpen] = useState(false);
  const [pwSaving, setPwSaving] = useState(false);
  const [pwError, setPwError] = useState('');

  // Super Admin TOTP MFA state
  const [mfaStatus, setMfaStatus] = useState<MfaStatus | null>(null);
  const [mfaPanelOpen, setMfaPanelOpen] = useState(false);

  useEffect(() => {
    if (!staff || !accessToken || staff.role !== 'super_admin') {
      setMfaStatus(null);
      setMfaPanelOpen(false);
      return;
    }
    let cancelled = false;
    fetchStaffMfaStatus(accessToken)
      .then((res) => {
        if (!cancelled) setMfaStatus(res);
      })
      .catch(() => {
        if (!cancelled) setMfaStatus(null);
      });
    return () => {
      cancelled = true;
    };
  }, [staff, accessToken]);

  const allowedTabs = staff ? RoleGuard.allowedAdminTabs(staff.role, staff.disabled) : [];
  const [activeTab, setActiveTab] = useState<string>(() => {
    const params = new URLSearchParams(route.search || '');
    const fromQuery = params.get('tab')?.trim() || '';
    if (fromQuery) return fromQuery;
    try {
      return window.localStorage.getItem('kym_2027_admin_active_tab') || '';
    } catch {
      return '';
    }
  });

  useEffect(() => {
    const params = new URLSearchParams(route.search || '');
    const fromQuery = params.get('tab')?.trim() || '';
    if (fromQuery && allowedTabs.includes(fromQuery)) {
      setActiveTab(fromQuery);
      return;
    }
    if (allowedTabs.length > 0 && !allowedTabs.includes(activeTab)) {
      setActiveTab(allowedTabs[0]);
    }
  }, [allowedTabs, activeTab, route.search]);

  useEffect(() => {
    if (!activeTab) return;
    try {
      window.localStorage.setItem('kym_2027_admin_active_tab', activeTab);
    } catch {
      // ignore storage errors
    }
  }, [activeTab]);

  // Pre-fill edit form when opened from public tabs via ?tab=...&edit=<id>
  useEffect(() => {
    const params = new URLSearchParams(route.search || '');
    const editId = params.get('edit')?.trim() || '';
    if (!editId) return;
    if (activeTab === 'events') {
      const ev = events.find((item) => item.id === editId);
      if (ev) {
        setEditingEventId(ev.id);
        setEvId(ev.id);
        setEvTitle(ev.title);
        setEvCat(ev.category);
        setEvDesc(ev.description);
        setEvRules(ev.rules);
        setEvJudging(ev.judgingCriteria);
        setEvCoordName(ev.coordinatorName);
        setEvCoordPhone(ev.coordinatorPhone);
      }
    } else if (activeTab === 'notices') {
      const n = notices.find((item) => item.id === editId);
      if (n) {
        setEditingNoticeId(n.id);
        setNoticeTitle(n.title);
        setNoticeBody(n.body);
        setNoticeType(n.type);
        setNoticePinned(n.pinned);
        setNoticeEventId(n.eventId || '');
      }
    }
  }, [route.search, activeTab, events, notices]);

  // Tab data
  const [lfItems, setLfItems] = useState<StaffLostFoundItem[]>([]);
  const [helpQueries, setHelpQueries] = useState<HelpQueryItem[]>([]);
  const [bugReports, setBugReports] = useState<BugReportItem[]>([]);
  const [overviewCounts, setOverviewCounts] = useState<AdminOverviewCounts | null>(null);
  const [galleryRows, setGalleryRows] = useState<Array<GalleryItem & { storagePath: string }>>([]);
  const [staffRows, setStaffRows] = useState<StaffAccountRow[]>([]);
  const [auditRows, setAuditRows] = useState<AuditLogRow[]>([]);
  const [auditPerformances, setAuditPerformances] = useState<AuditPerformanceLabel[]>([]);
  const [loadingTab, setLoadingTab] = useState(false);

  // Notices form
  const [noticeTitle, setNoticeTitle] = useState('');
  const [noticeBody, setNoticeBody] = useState('');
  const [noticeType, setNoticeType] = useState<Notice['type']>('general');
  const [noticePinned, setNoticePinned] = useState(false);
  const [noticeEventId, setNoticeEventId] = useState('');
  const [editingNoticeId, setEditingNoticeId] = useState<string | null>(null);
  const [savingNotice, setSavingNotice] = useState(false);

  // Daily Bites form
  const [biteDay, setBiteDay] = useState<number>(1);
  const [biteHeadline, setBiteHeadline] = useState('');
  const [biteSummary, setBiteSummary] = useState('');
  const [biteHighlightsText, setBiteHighlightsText] = useState('');
  const [savingBite, setSavingBite] = useState(false);

  useEffect(() => {
    const existing = dailyBites.find((b) => b.day === biteDay);
    if (existing) {
      setBiteHeadline(existing.headline);
      setBiteSummary(existing.summary);
      setBiteHighlightsText(existing.highlights.join('\n'));
    } else {
      setBiteHeadline('');
      setBiteSummary('');
      setBiteHighlightsText('');
    }
  }, [biteDay, dailyBites]);

  // Events form
  const [evId, setEvId] = useState('');
  const [evTitle, setEvTitle] = useState('');
  const [evCat, setEvCat] = useState<string>('Music');
  const [evDesc, setEvDesc] = useState('');
  const [evRules, setEvRules] = useState('');
  const [evJudging, setEvJudging] = useState('');
  const [evCoordName, setEvCoordName] = useState('');
  const [evCoordPhone, setEvCoordPhone] = useState('');
  const [editingEventId, setEditingEventId] = useState<string | null>(null);
  const [savingEvent, setSavingEvent] = useState(false);

  // Gallery upload form & Drive moderation
  const [galFile, setGalFile] = useState<File | null>(null);
  const [galDay, setGalDay] = useState(1);
  const [galCaption, setGalCaption] = useState('');
  const [galEventId, setGalEventId] = useState('');
  const [galUploading, setGalUploading] = useState(false);
  const [galUploadToDrive, setGalUploadToDrive] = useState(false);
  const [driveAdminItems, setDriveAdminItems] = useState<DriveImageItem[]>([]);
  const [driveAdminLoading, setDriveAdminLoading] = useState(false);
  const [editingGalleryRow, setEditingGalleryRow] = useState<(GalleryItem & { storagePath: string }) | null>(null);
  const [editGalCaption, setEditGalCaption] = useState('');
  const [editGalDay, setEditGalDay] = useState(1);
  const [editGalEventId, setEditGalEventId] = useState('');
  const [editGalSaving, setEditGalSaving] = useState(false);
  const [publishingGalleryId, setPublishingGalleryId] = useState<string | null>(null);

  // Contacts, Drive URL & YouTube Live form
  const [contactId, setContactId] = useState('');
  const [contactLabel, setContactLabel] = useState('');
  const [contactPhone, setContactPhone] = useState('');
  const [contactPos, setContactPos] = useState(1);
  const [driveUrlInput, setDriveUrlInput] = useState(driveUrl);
  const [youtubeLiveInput, setYoutubeLiveInput] = useState(youtubeLiveUrl);
  const [savingLiveUrl, setSavingLiveUrl] = useState(false);
  const [savingDriveUrl, setSavingDriveUrl] = useState(false);
  const [savingContact, setSavingContact] = useState(false);

  useEffect(() => {
    setDriveUrlInput(driveUrl);
  }, [driveUrl]);

  useEffect(() => {
    setYoutubeLiveInput(youtubeLiveUrl);
  }, [youtubeLiveUrl]);

  // Staff create/reset forms
  const [newStaffUserId, setNewStaffUserId] = useState('');
  const [newStaffDisplayName, setNewStaffDisplayName] = useState('');
  const [newStaffPassword, setNewStaffPassword] = useState('');
  const [newStaffRole, setNewStaffRole] = useState<StaffRole>('organiser');
  const [resetTargetId, setResetTargetId] = useState<string | null>(null);
  const [resetPwValue, setResetPwValue] = useState('');
  const [creatingStaff, setCreatingStaff] = useState(false);
  const [resettingPw, setResettingPw] = useState(false);

  // Reusable confirmation dialog state
  const [pendingConfirm, setPendingConfirm] = useState<{
    message: string;
    confirmLabel: string;
    action: () => Promise<void>;
  } | null>(null);
  const [confirmBusy, setConfirmBusy] = useState(false);

  const runConfirmedAction = async () => {
    if (!pendingConfirm || confirmBusy) return;
    setConfirmBusy(true);
    try {
      await pendingConfirm.action();
      setPendingConfirm(null);
    } finally {
      setConfirmBusy(false);
    }
  };

  const handleErr = useCallback(
    (err: unknown) => {
      showToast(translateSupabaseError(err, prefs.lang, Boolean(staff)), 'error');
    },
    [prefs.lang, showToast, staff],
  );

  const loadTabData = useCallback(
    async (tab: string) => {
      if (!accessToken || !staff) return;
      setLoadingTab(true);
      try {
        if (tab === 'lost_found' && RoleGuard.canViewLostFound(staff.role, staff.disabled)) {
          const rows = await adminFetchLostFound(accessToken);
          setLfItems(rows);
        } else if (tab === 'queries' && RoleGuard.canViewQueries(staff.role, staff.disabled)) {
          const rows = await adminFetchHelpQueries(accessToken);
          setHelpQueries(rows);
        } else if (tab === 'bug_reports' && RoleGuard.canManageBugReports(staff.role, staff.disabled)) {
          const rows = await adminFetchBugReports(accessToken);
          setBugReports(rows);
        } else if (tab === 'gallery' && RoleGuard.canUploadGallery(staff.role, staff.disabled)) {
          const isSuperAdmin = RoleGuard.canManageAll(staff.role, staff.disabled);
          const [rows, staffList] = await Promise.all([
            adminFetchGalleryRows(accessToken),
            isSuperAdmin ? adminFetchStaff(accessToken).catch(() => []) : Promise.resolve(null),
          ]);
          setGalleryRows(rows);
          if (staffList) setStaffRows(staffList);
          if (isSuperAdmin && driveUrl) {
            setDriveAdminLoading(true);
            try {
              const items = await listAdminDrive(driveUrl, 'gallery');
              setDriveAdminItems(items);
            } catch {
              setDriveAdminItems([]);
            } finally {
              setDriveAdminLoading(false);
            }
          } else {
            setDriveAdminItems([]);
          }
        } else if (tab === 'staff' && RoleGuard.canManageStaff(staff.role, staff.disabled)) {
          const rows = await adminFetchStaff(accessToken);
          setStaffRows(rows);
        } else if (tab === 'audit' && RoleGuard.canManageAll(staff.role, staff.disabled)) {
          const [rows, staffList, perfList] = await Promise.all([
            adminFetchAuditLog(accessToken),
            adminFetchStaff(accessToken),
            adminFetchPerformanceLabels(accessToken).catch(() => []),
          ]);
          setAuditRows(rows);
          setStaffRows(staffList);
          setAuditPerformances(perfList);
        }
      } catch (err) {
        handleErr(err);
      } finally {
        setLoadingTab(false);
      }
    },
    [accessToken, staff, driveUrl, handleErr],
  );

  useEffect(() => {
    if (staff && activeTab) {
      loadTabData(activeTab);
    }
  }, [staff, activeTab, loadTabData]);

  useEffect(() => {
    if (!staff || !accessToken || staff.disabled || staff.role === 'volunteer') return;
    let active = true;
    void adminFetchOverviewCounts(accessToken)
      .then((counts) => {
        if (active) setOverviewCounts(counts);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [staff, accessToken, activeTab]);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoginError('');
    const lockout = getLockoutState();
    if (lockout.lockedUntil > Date.now()) {
      const mins = Math.ceil((lockout.lockedUntil - Date.now()) / 60000);
      setLoginError(`Too many failed attempts. Please wait ${mins} min(s) and try again.`);
      return;
    }
    if (!userIdInput.trim() || !passwordInput) {
      setLoginError('Please enter both User ID and password.');
      return;
    }
    setSigningIn(true);
    try {
      const { session, profile } = await signInStaff(userIdInput, passwordInput);
      resetLoginLockout();
      setStaffSession(session, profile);
      setPasswordInput('');
      showToast(`Signed in as ${profile.displayName} (${profile.role})`, 'success');
    } catch (err) {
      recordFailedLogin();
      setLoginError(translateSupabaseError(err, prefs.lang, false));
    } finally {
      setSigningIn(false);
    }
  };

  const handleChangeOwnPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!accessToken || !staff) return;
    setPwError('');
    if (!isStrongStaffPassword(newOwnPw)) {
      setPwError('Password must be at least 8 characters with letters and numbers.');
      return;
    }
    if (newOwnPw !== confirmOwnPw) {
      setPwError('Passwords do not match.');
      return;
    }
    setPwSaving(true);
    try {
      await changeOwnStaffPassword(accessToken, newOwnPw);
      const existing = readStoredSession();
      setStaffSession(
        existing
          ? { ...existing, accessToken, userId: staff.id, lastActivityAt: Date.now() }
          : { accessToken, userId: staff.id, email: '', lastActivityAt: Date.now() },
        { ...staff, mustChangePassword: false },
      );
      setNewOwnPw('');
      setConfirmOwnPw('');
      setPwModalOpen(false);
      showToast('Password updated successfully.', 'success');
    } catch (err) {
      setPwError(translateSupabaseError(err, prefs.lang, true));
    } finally {
      setPwSaving(false);
    }
  };

  if (!configured) {
    return (
      <div className="stack-md">
        <PageTopBar title={s.staff_login_title} />
        <div className="fest-card fest-card-muted empty-state">
          <p className="m-0 muted-text">{s.fallback_notice_unconfigured}</p>
        </div>
      </div>
    );
  }

  // Login screen
  if (!staff || !accessToken) {
    return (
      <div className="admin-login-shell stack-md">
        <PageTopBar title={s.staff_login_title} />
        <form className="fest-card fest-card-primary fest-card-pad admin-login-card stack-sm" onSubmit={handleLogin}>
          <div className="row-center">
            <img
              src="/images/launcher_emblem.jpg"
              alt={s.app_name}
              className="admin-login-logo"
              width={44}
              height={44}
            />
            <div className="stack-xs">
              <div className="row-center">
                <Shield size={16} className="text-primary" aria-hidden="true" />
                <h2 className="m-0 font-display text-lg">Authorised Staff Sign-In</h2>
              </div>
              <p className="m-0 text-xs muted-text">Sign in with your assigned festival staff credentials.</p>
            </div>
          </div>
          <div className="field-group">
            <label htmlFor="admin-user-id" className="field-label">
              User ID
            </label>
            <input
              id="admin-user-id"
              type="text"
              className="input-field"
              autoComplete="username"
              value={userIdInput}
              onChange={(e) => setUserIdInput(e.target.value)}
              required
            />
          </div>
          <div className="field-group">
            <label htmlFor="admin-password" className="field-label">
              Password
            </label>
            <input
              id="admin-password"
              type="password"
              className="input-field"
              autoComplete="current-password"
              value={passwordInput}
              onChange={(e) => setPasswordInput(e.target.value)}
              required
            />
          </div>
          {loginError ? (
            <div className="field-error" role="alert">
              {loginError}
            </div>
          ) : null}
          <button
            type="submit"
            className={signingIn ? 'btn btn-primary btn-full btn-loading' : 'btn btn-primary btn-full'}
            disabled={signingIn}
          >
            {signingIn ? 'Signing in…' : 'Sign In'}
          </button>
        </form>
      </div>
    );
  }

  // Forced password change screen (never forced for volunteer)
  if (RoleGuard.mustForcePasswordChange(staff.role, staff.mustChangePassword)) {
    return (
      <div className="admin-login-shell stack-md">
        <PageTopBar title="Change Temporary Password" />
        <form className="fest-card fest-card-pad stack-sm" onSubmit={handleChangeOwnPassword}>
          <p className="m-0 text-sm muted-text">
            For security, you must set a new password before accessing the staff portal (minimum 8 characters, including letters and numbers).
          </p>
          <div className="field-group">
            <label htmlFor="force-new-pw" className="field-label">
              New Password
            </label>
            <input
              id="force-new-pw"
              type="password"
              className="input-field"
              autoComplete="new-password"
              value={newOwnPw}
              onChange={(e) => setNewOwnPw(e.target.value)}
              required
            />
          </div>
          <div className="field-group">
            <label htmlFor="force-confirm-pw" className="field-label">
              Confirm Password
            </label>
            <input
              id="force-confirm-pw"
              type="password"
              className="input-field"
              autoComplete="new-password"
              value={confirmOwnPw}
              onChange={(e) => setConfirmOwnPw(e.target.value)}
              required
            />
          </div>
          {pwError ? (
            <div className="field-error" role="alert">
              {pwError}
            </div>
          ) : null}
          <div className="row-wrap">
            <button type="submit" className="btn btn-primary" disabled={pwSaving}>
              {pwSaving ? 'Saving…' : 'Update Password'}
            </button>
            <button type="button" className="btn btn-outline" onClick={() => logoutStaff()}>
              Sign Out
            </button>
          </div>
        </form>
      </div>
    );
  }

  // Enforce TOTP MFA challenge for super_admin accounts that have a verified factor enrolled
  const verifiedMfaFactor =
    staff.role === 'super_admin'
      ? (mfaStatus?.factors || []).find((f) => f.status === 'verified') || null
      : null;
  if (verifiedMfaFactor && mfaStatus?.aal !== 'aal2' && accessToken) {
    return (
      <AdminMfaChallenge
        accessToken={accessToken}
        factorId={verifiedMfaFactor.id}
        onVerified={(upgraded) => {
          setStaffSession(upgraded, staff);
          setMfaStatus((prev) => (prev ? { ...prev, aal: 'aal2' } : { aal: 'aal2', factors: [verifiedMfaFactor] }));
          showToast('Two-factor verification successful.', 'success');
        }}
        onSignOut={() => logoutStaff()}
      />
    );
  }

  const canPostNotices = RoleGuard.canPostNotices(staff.role, staff.disabled);
  const canManageNotices = RoleGuard.canManageNotices(staff.role, staff.disabled);
  const canManageDailyBites = RoleGuard.canManageDailyBites(staff.role, staff.disabled);
  const canManageLf = RoleGuard.canManageLostFound(staff.role, staff.disabled);
  const canManageQueries = RoleGuard.canManageQueries(staff.role, staff.disabled);
  const canEditGallery = RoleGuard.canManageAll(staff.role, staff.disabled);
  const canDeleteGallery = RoleGuard.canDeleteGallery(staff.role, staff.disabled);
  const canChangeOwnPw = RoleGuard.canChangeOwnPassword(staff.role, staff.disabled);

  const handleSaveNotice = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!noticeTitle.trim() || !noticeBody.trim() || savingNotice) return;
    setSavingNotice(true);
    const createdTitle = noticeTitle.trim();
    const createdBody = noticeBody.trim();
    const createdType = noticeType;
    const clientRequestId = generateClientRequestId();
    const clearForm = () => {
      setEditingNoticeId(null);
      setNoticeTitle('');
      setNoticeBody('');
      setNoticeType('general');
      setNoticePinned(false);
      setNoticeEventId('');
    };
    const saveOffline = async () => {
      if (editingNoticeId && canManageNotices) {
        await enqueueOfflineItem({
          kind: 'notice_update',
          label: `Update notice: ${createdTitle}`,
          payload: {
            id: editingNoticeId,
            title: createdTitle,
            body: createdBody,
            type: createdType,
            pinned: noticePinned,
            eventId: noticeEventId || null,
          },
        });
      } else {
        await enqueueOfflineItem({
          kind: 'notice_create',
          label: `New notice: ${createdTitle}`,
          clientRequestId,
          payload: {
            title: createdTitle,
            body: createdBody,
            type: createdType,
            pinned: noticePinned,
            eventId: noticeEventId || null,
          },
        });
      }
      clearForm();
      showToast(OFFLINE_SAVED_NOTICE, 'warning');
    };
    if (!isOnline) {
      try {
        await saveOffline();
      } catch (err) {
        handleErr(err);
      } finally {
        setSavingNotice(false);
      }
      return;
    }
    try {
      if (editingNoticeId && canManageNotices) {
        await adminUpdateNotice(accessToken, editingNoticeId, {
          title: createdTitle,
          body: createdBody,
          type: createdType,
          pinned: noticePinned,
          eventId: noticeEventId || null,
        });
        showToast('Notice updated.', 'success');
      } else {
        const created = await adminCreateNotice(accessToken, {
          title: createdTitle,
          body: createdBody,
          type: createdType,
          pinned: noticePinned,
          eventId: noticeEventId || null,
          clientRequestId,
        });
        if (canPostNotices) {
          if (!created?.duplicate) {
            try {
              const pushResult = await sendNoticePushNotification(accessToken, {
                noticeId: created?.id,
                title: createdTitle,
                body: createdBody,
                type: createdType,
              });
              if (pushResult.sent > 0) {
                showToast(
                  `Notice published. Notification sent to ${pushResult.sent} subscriber${pushResult.sent === 1 ? '' : 's'}.`,
                  'success',
                );
              } else if (pushResult.failed > 0) {
                showToast(
                  `Notice published, but ${pushResult.failed} push notification(s) failed (check VAPID keys).`,
                  'info',
                );
              } else {
                showToast('Notice published (0 active push subscribers).', 'success');
              }
            } catch (pushErr) {
              const msg = pushErr instanceof Error ? pushErr.message : 'Push request failed.';
              showToast(`Notice published, but push failed: ${msg}`, 'info');
            }
          } else {
            showToast('Notice already published.', 'success');
          }
        } else {
          showToast(created?.duplicate ? 'Notice already published.' : 'Notice published.', 'success');
        }
      }
      clearForm();
      await refreshRemoteData();
    } catch (err) {
      if (isLikelyOfflineError(err)) {
        try {
          await saveOffline();
          return;
        } catch {
          // fall through
        }
      }
      handleErr(err);
    } finally {
      setSavingNotice(false);
    }
  };

  const handleSaveDailyBite = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canManageDailyBites || savingBite) return;
    const headline = biteHeadline.trim();
    const summary = biteSummary.trim();
    if (!headline || !summary) {
      showToast('Please enter both a headline and summary.', 'warning');
      return;
    }
    const highlights = biteHighlightsText
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter(Boolean)
      .slice(0, 8);
    setSavingBite(true);
    const saveOffline = async () => {
      await enqueueOfflineItem({
        kind: 'daily_bite_save',
        label: `Day ${biteDay} Daily Bite: ${headline}`,
        payload: { day: biteDay, headline, summary, highlights },
      });
      showToast(OFFLINE_SAVED_NOTICE, 'warning');
    };
    if (!isOnline) {
      try {
        await saveOffline();
      } catch (err) {
        handleErr(err);
      } finally {
        setSavingBite(false);
      }
      return;
    }
    try {
      await adminSaveDailyBite(accessToken, {
        day: biteDay,
        headline,
        summary,
        highlights,
      });
      showToast(`Day ${biteDay} Daily Bite saved.`, 'success');
      await refreshRemoteData();
    } catch (err) {
      if (isLikelyOfflineError(err)) {
        try {
          await saveOffline();
          return;
        } catch {
          // fall through
        }
      }
      handleErr(err);
    } finally {
      setSavingBite(false);
    }
  };

  const handleSaveEvent = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!evId.trim() || !evTitle.trim() || savingEvent) return;
    setSavingEvent(true);
    const clearEventForm = () => {
      setEditingEventId(null);
      setEvId('');
      setEvTitle('');
      setEvDesc('');
      setEvRules('');
      setEvJudging('');
      setEvCoordName('');
      setEvCoordPhone('');
    };
    const saveOffline = async () => {
      await enqueueOfflineItem({
        kind: 'event_save',
        label: `${editingEventId ? 'Update' : 'Create'} event: ${evTitle.trim()}`,
        payload: {
          id: evId.trim(),
          title: evTitle.trim(),
          category: evCat,
          description: evDesc,
          rules: evRules,
          judgingCriteria: evJudging,
          coordinatorName: evCoordName,
          coordinatorPhone: evCoordPhone,
          isNew: !editingEventId,
        },
      });
      clearEventForm();
      showToast(OFFLINE_SAVED_NOTICE, 'warning');
    };
    if (!isOnline) {
      try {
        await saveOffline();
      } catch (err) {
        handleErr(err);
      } finally {
        setSavingEvent(false);
      }
      return;
    }
    try {
      await adminSaveEvent(
        accessToken,
        evId,
        {
          title: evTitle,
          category: evCat,
          description: evDesc,
          rules: evRules,
          judgingCriteria: evJudging,
          coordinatorName: evCoordName,
          coordinatorPhone: evCoordPhone,
        },
        !editingEventId,
      );
      showToast(editingEventId ? 'Event updated.' : 'Event created.', 'success');
      clearEventForm();
      await refreshRemoteData();
    } catch (err) {
      if (isLikelyOfflineError(err)) {
        try {
          await saveOffline();
          return;
        } catch {
          // fall through
        }
      }
      handleErr(err);
    } finally {
      setSavingEvent(false);
    }
  };

  const handleUploadGallery = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!galFile) {
      showToast('Select a JPEG, PNG, or WebP image first.', 'warning');
      return;
    }
    if (!ALLOWED_IMAGE_TYPES.includes(galFile.type.toLowerCase())) {
      showToast('Only JPEG, PNG, and WebP images are allowed.', 'error');
      return;
    }
    setGalUploading(true);
    try {
      const uploadStatus: 'pending' | 'approved' = canEditGallery ? 'approved' : 'pending';
      const useDrive = Boolean(driveUrl);
      await uploadGalleryImage(accessToken, galFile, {
        day: galDay,
        caption: galCaption,
        eventId: galEventId || null,
        status: uploadStatus,
        createdBy: staff.id,
        driveUrl: useDrive ? driveUrl : undefined,
      });
      setGalFile(null);
      setGalCaption('');
      setGalEventId('');
      showToast(
        uploadStatus === 'pending'
          ? 'Sent for approval'
          : useDrive
            ? 'Photo uploaded to Google Drive & gallery.'
            : 'Photo published to gallery.',
        'success',
      );
      await loadTabData('gallery');
      if (uploadStatus === 'approved') {
        await refreshRemoteData();
      }
    } catch (err) {
      handleErr(err);
    } finally {
      setGalUploading(false);
    }
  };

  const handlePublishGallery = async (g: GalleryItem & { storagePath: string }) => {
    if (!canEditGallery || publishingGalleryId) return;
    setPublishingGalleryId(g.id);
    try {
      await approveGalleryImage(accessToken, g.id);
      showToast('Gallery photo published.', 'success');
      await loadTabData('gallery');
      await refreshRemoteData();
    } catch (err) {
      const code = (err as { code?: string } | null)?.code;
      if (code === 'NO_ROW_UPDATED') {
        showToast((err as Error).message, 'error');
      } else {
        handleErr(err);
      }
    } finally {
      setPublishingGalleryId(null);
    }
  };

  const openEditGallery = (g: GalleryItem & { storagePath: string }) => {
    setEditingGalleryRow(g);
    setEditGalCaption(g.caption || '');
    setEditGalDay(g.day >= 1 && g.day <= 5 ? g.day : 1);
    setEditGalEventId(g.eventId || '');
  };

  const handleSaveGalleryEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingGalleryRow || !canEditGallery || editGalSaving) return;
    setEditGalSaving(true);
    try {
      await updateGalleryImage(accessToken, editingGalleryRow.id, {
        caption: editGalCaption,
        day: editGalDay,
        eventId: editGalEventId || null,
      });
      setEditingGalleryRow(null);
      showToast('Gallery photo updated.', 'success');
      await loadTabData('gallery');
      await refreshRemoteData();
    } catch (err) {
      const code = (err as { code?: string } | null)?.code;
      if (code === 'NO_ROW_UPDATED') {
        showToast((err as Error).message, 'error');
      } else {
        handleErr(err);
      }
    } finally {
      setEditGalSaving(false);
    }
  };

  const handleCreateStaff = async (e: React.FormEvent) => {
    e.preventDefault();
    if (creatingStaff) return;
    if (!isStrongStaffPassword(newStaffPassword)) {
      showToast('Staff password must be 8+ chars with letters and numbers.', 'warning');
      return;
    }
    if (newStaffRole === 'volunteer' && staffRows.some((r) => r.role === 'volunteer')) {
      showToast('Only one shared volunteer account is allowed.', 'error');
      return;
    }
    setCreatingStaff(true);
    try {
      await adminCreateStaffAccount(accessToken, {
        userId: newStaffUserId,
        displayName: newStaffDisplayName,
        password: newStaffPassword,
        role: newStaffRole,
      });
      setNewStaffUserId('');
      setNewStaffDisplayName('');
      setNewStaffPassword('');
      showToast('Staff account created.', 'success');
      await loadTabData('staff');
    } catch (err) {
      handleErr(err);
    } finally {
      setCreatingStaff(false);
    }
  };

  const handleResetPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!resetTargetId || resettingPw) return;
    if (!isStrongStaffPassword(resetPwValue)) {
      showToast('Password must be 8+ chars with letters and numbers.', 'warning');
      return;
    }
    setResettingPw(true);
    try {
      await adminResetStaffPassword(accessToken, resetTargetId, resetPwValue);
      setResetTargetId(null);
      setResetPwValue('');
      showToast('Password reset successfully.', 'success');
      await loadTabData('staff');
    } catch (err) {
      handleErr(err);
    } finally {
      setResettingPw(false);
    }
  };

  return (
    <div className="stack-lg">
      <div className="fest-card fest-card-primary fest-card-pad admin-topbar">
        <div className="stack-xs">
          <PageTopBar title={s.tile_admin} showBack={false} />
          <div className="row-wrap text-xs muted-text">
            <span>Signed in as <strong>{staff.displayName}</strong></span>
            <span className="pill pill-primary">{ROLE_LABELS[staff.role] || staff.role}</span>
          </div>
        </div>
        <div className="admin-topbar-actions">
          {canChangeOwnPw ? (
            <button
              type="button"
              className="btn btn-outline btn-sm"
              onClick={() => setPwModalOpen((v) => !v)}
            >
              <KeyRound size={14} aria-hidden="true" />
              Change Password
            </button>
          ) : null}
          {staff.role === 'super_admin' ? (
            <button
              type="button"
              className="btn btn-outline btn-sm"
              onClick={() => setMfaPanelOpen((v) => !v)}
            >
              <Shield size={14} aria-hidden="true" />
              {verifiedMfaFactor ? '2FA On' : 'Set Up 2FA'}
            </button>
          ) : null}
          <button
            type="button"
            className="btn btn-outline btn-sm"
            onClick={() => {
              refreshRemoteData();
              if (activeTab) loadTabData(activeTab);
            }}
          >
            <RefreshCw size={14} aria-hidden="true" />
            Refresh
          </button>
          <button type="button" className="btn btn-danger btn-sm" onClick={() => logoutStaff()}>
            <LogOut size={14} aria-hidden="true" />
            Sign Out
          </button>
        </div>
      </div>

      {staff.role === 'super_admin' && mfaStatus && !verifiedMfaFactor && !mfaPanelOpen ? (
        <div className="fest-card fest-card-pad row-between-wrap">
          <span className="text-sm">
            Security recommendation: enable <strong>Two-Factor Authentication (TOTP MFA)</strong> for this Super Admin account.
          </span>
          <button type="button" className="btn btn-primary btn-sm" onClick={() => setMfaPanelOpen(true)}>
            Set Up 2FA
          </button>
        </div>
      ) : null}

      {mfaPanelOpen && staff.role === 'super_admin' && accessToken ? (
        <AdminMfaSetupCard
          accessToken={accessToken}
          status={mfaStatus}
          onStatusChange={setMfaStatus}
          onSessionUpgraded={(upgraded) => {
            setStaffSession(upgraded, staff);
            showToast('Two-factor authentication is now enabled.', 'success');
          }}
          onClose={() => setMfaPanelOpen(false)}
        />
      ) : null}

      {pwModalOpen && canChangeOwnPw ? (
        <form className="fest-card fest-card-pad stack-sm" onSubmit={handleChangeOwnPassword}>
          <h2 className="card-heading m-0">Change Your Password</h2>
          <div className="field-group">
            <label htmlFor="own-new-pw" className="field-label">
              New Password (8+ chars, letters &amp; numbers)
            </label>
            <input
              id="own-new-pw"
              type="password"
              className="input-field"
              autoComplete="new-password"
              value={newOwnPw}
              onChange={(e) => setNewOwnPw(e.target.value)}
              required
            />
          </div>
          <div className="field-group">
            <label htmlFor="own-confirm-pw" className="field-label">
              Confirm Password
            </label>
            <input
              id="own-confirm-pw"
              type="password"
              className="input-field"
              autoComplete="new-password"
              value={confirmOwnPw}
              onChange={(e) => setConfirmOwnPw(e.target.value)}
              required
            />
          </div>
          {pwError ? <div className="field-error" role="alert">{pwError}</div> : null}
          <div className="row-wrap">
            <button type="submit" className="btn btn-primary btn-sm" disabled={pwSaving}>
              Save Password
            </button>
            <button type="button" className="btn btn-outline btn-sm" onClick={() => setPwModalOpen(false)}>
              Cancel
            </button>
          </div>
        </form>
      ) : null}

      {overviewCounts ? (
        <section className="admin-overview-grid" aria-label="Admin overview">
          <div className="fest-card admin-kpi-card">
            <span className="admin-kpi-label">Push Subscribers</span>
            <span className="admin-kpi-value">{overviewCounts.pushSubscribers}</span>
          </div>
          <button
            type="button"
            className="fest-card admin-kpi-card admin-kpi-btn"
            onClick={() => allowedTabs.includes('gallery') && setActiveTab('gallery')}
          >
            <span className="admin-kpi-label">Pending Gallery</span>
            <span className="admin-kpi-value">{overviewCounts.pendingGallery}</span>
          </button>
          <button
            type="button"
            className="fest-card admin-kpi-card admin-kpi-btn"
            onClick={() => allowedTabs.includes('lost_found') && setActiveTab('lost_found')}
          >
            <span className="admin-kpi-label">Open Lost &amp; Found</span>
            <span className="admin-kpi-value">{overviewCounts.openLostFound}</span>
          </button>
          <button
            type="button"
            className="fest-card admin-kpi-card admin-kpi-btn"
            onClick={() => allowedTabs.includes('live_status') && setActiveTab('live_status')}
          >
            <span className="admin-kpi-label">Live Stages</span>
            <span className="admin-kpi-value">{overviewCounts.livePerformances}</span>
          </button>
          <button
            type="button"
            className="fest-card admin-kpi-card admin-kpi-btn"
            onClick={() => allowedTabs.includes('queries') && setActiveTab('queries')}
          >
            <span className="admin-kpi-label">Open Queries</span>
            <span className="admin-kpi-value">{overviewCounts.openQueries}</span>
          </button>
        </section>
      ) : null}

      <OfflineSyncPanel
        scope="admin"
        accessToken={accessToken}
        onAdminSynced={() => {
          void refreshRemoteData();
          if (activeTab) void loadTabData(activeTab);
        }}
        compactWhenEmpty={false}
      />

      <div className="admin-tab-bar" role="tablist" aria-label="Admin sections">
        {allowedTabs.map((tab) => (
          <button
            key={tab}
            type="button"
            role="tab"
            aria-selected={activeTab === tab}
            className={activeTab === tab ? 'admin-tab-btn active' : 'admin-tab-btn'}
            onClick={() => setActiveTab(tab)}
          >
            {tab === 'live_status' ? s.live_status_tab : TAB_LABELS[tab] || tab}
          </button>
        ))}
      </div>

      {loadingTab ? <p className="text-sm muted-text m-0">Loading…</p> : null}

      {/* LIVE STATUS TAB (super_admin and tech_volunteer only) */}
      {activeTab === 'live_status' && RoleGuard.canManageLiveStatus(staff.role, staff.disabled) ? (
        <AdminLiveStatusTab />
      ) : null}

      {/* NOTICES TAB */}
      {activeTab === 'notices' && RoleGuard.canPostNotices(staff.role, staff.disabled) ? (
        <div className="stack-md">
          <form className="fest-card fest-card-pad stack-sm" onSubmit={handleSaveNotice}>
            <SectionHeader title={editingNoticeId ? 'Edit Notice' : 'Publish New Notice'} />
            <div className="field-group">
              <label htmlFor="n-title" className="field-label">Title</label>
              <input
                id="n-title"
                className="input-field"
                value={noticeTitle}
                onChange={(e) => setNoticeTitle(e.target.value)}
                required
              />
            </div>
            <div className="field-group">
              <label htmlFor="n-body" className="field-label">Message</label>
              <textarea
                id="n-body"
                rows={3}
                className="input-field"
                value={noticeBody}
                onChange={(e) => setNoticeBody(e.target.value)}
                required
              />
            </div>
            <div className="row-wrap">
              <div className="field-group flex-1">
                <label htmlFor="n-type" className="field-label">Type</label>
                <select
                  id="n-type"
                  className="input-field"
                  value={noticeType}
                  onChange={(e) => setNoticeType(e.target.value as Notice['type'])}
                >
                  <option value="general">General</option>
                  <option value="event">Event</option>
                  <option value="alert">Alert</option>
                </select>
              </div>
              <div className="field-group flex-1">
                <label htmlFor="n-event" className="field-label">Linked Event (optional)</label>
                <select
                  id="n-event"
                  className="input-field"
                  value={noticeEventId}
                  onChange={(e) => setNoticeEventId(e.target.value)}
                >
                  <option value="">None</option>
                  {events.map((ev) => (
                    <option key={ev.id} value={ev.id}>{ev.title}</option>
                  ))}
                </select>
              </div>
            </div>
            <label className="checkbox-row text-sm">
              <input
                type="checkbox"
                checked={noticePinned}
                onChange={(e) => setNoticePinned(e.target.checked)}
              />
              Pin notice to top
            </label>
            <div className="row-wrap">
              <button type="submit" className="btn btn-primary btn-sm" disabled={savingNotice}>
                <Plus size={14} aria-hidden="true" />
                {savingNotice ? 'Saving…' : editingNoticeId ? 'Update Notice' : 'Publish Notice'}
              </button>
              {editingNoticeId ? (
                <button
                  type="button"
                  className="btn btn-outline btn-sm"
                  onClick={() => {
                    setEditingNoticeId(null);
                    setNoticeTitle('');
                    setNoticeBody('');
                    setNoticeType('general');
                    setNoticePinned(false);
                    setNoticeEventId('');
                  }}
                >
                  Cancel Edit
                </button>
              ) : null}
            </div>
          </form>

          <div className="stack-sm">
            {notices.map((n) => (
              <div key={n.id} className="fest-card fest-card-pad row-between-wrap">
                <div className="stack-xs flex-1">
                  <div className="text-xs muted-text font-bold uppercase">
                    {[n.pinned ? 'PINNED' : '', n.type.toUpperCase(), formatDisplayDate(n.createdAtMillis)]
                      .filter(Boolean)
                      .join(' · ')}
                  </div>
                  <div className="font-bold">{n.title}</div>
                  <div className="text-sm muted-text">{n.body}</div>
                </div>
                {canManageNotices ? (
                  <div className="row-wrap">
                    <button
                      type="button"
                      className="btn btn-outline btn-sm"
                      onClick={() => {
                        setEditingNoticeId(n.id);
                        setNoticeTitle(n.title);
                        setNoticeBody(n.body);
                        setNoticeType(n.type);
                        setNoticePinned(n.pinned);
                        setNoticeEventId(n.eventId || '');
                      }}
                    >
                      Edit
                    </button>
                    <button
                      type="button"
                      className="btn btn-danger btn-sm"
                      aria-label={`Delete notice ${n.title}`}
                      onClick={() =>
                        setPendingConfirm({
                          message: `Delete notice "${n.title}"? This cannot be undone.`,
                          confirmLabel: 'Delete',
                          action: async () => {
                            try {
                              await adminDeleteNotice(accessToken, n.id);
                              showToast('Notice deleted.', 'success');
                              await refreshRemoteData();
                            } catch (err) {
                              handleErr(err);
                            }
                          },
                        })
                      }
                    >
                      <Trash2 size={14} aria-hidden="true" />
                    </button>
                  </div>
                ) : null}
              </div>
            ))}
          </div>
        </div>
      ) : null}

      {/* DAILY BITES TAB (super_admin and organiser) */}
      {activeTab === 'daily_bites' && canManageDailyBites ? (
        <div className="stack-md">
          <form className="fest-card fest-card-pad stack-sm" onSubmit={handleSaveDailyBite}>
            <SectionHeader title={`Edit Day ${biteDay} Daily Bite`} />
            <div className="field-group">
              <label htmlFor="db-day" className="field-label">Festival Day</label>
              <select
                id="db-day"
                className="input-field"
                value={biteDay}
                onChange={(e) => setBiteDay(Number(e.target.value))}
              >
                <option value={1}>Day 1 · 6 Jan 2027</option>
                <option value={2}>Day 2 · 7 Jan 2027</option>
                <option value={3}>Day 3 · 8 Jan 2027</option>
                <option value={4}>Day 4 · 9 Jan 2027</option>
                <option value={5}>Day 5 · 10 Jan 2027</option>
              </select>
            </div>
            <div className="field-group">
              <label htmlFor="db-headline" className="field-label">Headline</label>
              <input
                id="db-headline"
                className="input-field"
                maxLength={120}
                value={biteHeadline}
                onChange={(e) => setBiteHeadline(e.target.value)}
                placeholder="e.g., Inauguration Day Highlights"
                required
              />
            </div>
            <div className="field-group">
              <label htmlFor="db-summary" className="field-label">Newsletter Summary</label>
              <textarea
                id="db-summary"
                rows={4}
                className="input-field"
                maxLength={1200}
                value={biteSummary}
                onChange={(e) => setBiteSummary(e.target.value)}
                placeholder="Share the key moments, schedule notes, and updates for this day."
                required
              />
            </div>
            <div className="field-group">
              <label htmlFor="db-highlights" className="field-label">Highlights (optional, one per line, max 8)</label>
              <textarea
                id="db-highlights"
                rows={3}
                className="input-field"
                value={biteHighlightsText}
                onChange={(e) => setBiteHighlightsText(e.target.value)}
                placeholder={'Opening procession at 9:30 AM\nClassical Music finals at Swatantrata Bhawan'}
              />
            </div>
            <div className="row-wrap">
              <button type="submit" className="btn btn-primary btn-sm" disabled={savingBite}>
                {savingBite ? 'Saving…' : 'Save Daily Bite'}
              </button>
              {dailyBites.some((b) => b.day === biteDay) ? (
                <button
                  type="button"
                  className="btn btn-danger btn-sm"
                  onClick={() =>
                    setPendingConfirm({
                      message: `Delete the Day ${biteDay} Daily Bite edition? This cannot be undone.`,
                      confirmLabel: 'Delete',
                      action: async () => {
                        try {
                          await adminDeleteDailyBite(accessToken, biteDay);
                          showToast(`Day ${biteDay} Daily Bite deleted.`, 'success');
                          await refreshRemoteData();
                        } catch (err) {
                          handleErr(err);
                        }
                      },
                    })
                  }
                >
                  <Trash2 size={14} aria-hidden="true" />
                  Delete Edition
                </button>
              ) : null}
            </div>
          </form>

          <div className="stack-sm">
            {[1, 2, 3, 4, 5].map((day) => {
              const entry = dailyBites.find((b) => b.day === day);
              return (
                <div key={day} className="fest-card fest-card-pad row-between-wrap">
                  <div className="stack-xs flex-1">
                    <div className="text-xs muted-text font-bold uppercase">
                      {`Day ${day} · ${entry ? 'Published' : 'Empty'}`}
                    </div>
                    <div className="font-bold">{entry ? entry.headline : 'No edition published yet'}</div>
                    {entry ? <div className="text-sm muted-text">{entry.summary}</div> : null}
                  </div>
                  <div className="row-wrap">
                    <button
                      type="button"
                      className="btn btn-outline btn-sm"
                      onClick={() => setBiteDay(day)}
                    >
                      <Pencil size={13} aria-hidden="true" />
                      {entry ? 'Edit' : 'Write'}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      ) : null}

      {/* EVENTS TAB (super_admin only) */}
      {activeTab === 'events' && RoleGuard.canManageAll(staff.role, staff.disabled) ? (
        <div className="stack-md">
          <form className="fest-card fest-card-pad stack-sm" onSubmit={handleSaveEvent}>
            <SectionHeader title={editingEventId ? 'Edit Event' : 'Add Event'} />
            <div className="row-wrap">
              <div className="field-group flex-1">
                <label htmlFor="ev-id" className="field-label">Event Slug ID</label>
                <input
                  id="ev-id"
                  className="input-field"
                  disabled={Boolean(editingEventId)}
                  value={evId}
                  onChange={(e) => setEvId(e.target.value)}
                  required
                />
              </div>
              <div className="field-group flex-1">
                <label htmlFor="ev-cat" className="field-label">Category</label>
                <select
                  id="ev-cat"
                  className="input-field"
                  value={evCat}
                  onChange={(e) => setEvCat(e.target.value)}
                >
                  {EVENT_CATEGORIES.map((c) => (
                    <option key={c} value={c}>{c}</option>
                  ))}
                </select>
              </div>
            </div>
            <div className="row-wrap">
              <div className="field-group flex-1">
                <label htmlFor="ev-title" className="field-label">Title</label>
                <input id="ev-title" className="input-field" value={evTitle} onChange={(e) => setEvTitle(e.target.value)} required />
              </div>
            </div>
            <div className="field-group">
              <label htmlFor="ev-desc" className="field-label">Description</label>
              <textarea id="ev-desc" rows={2} className="input-field" value={evDesc} onChange={(e) => setEvDesc(e.target.value)} />
            </div>
            <div className="field-group">
              <label htmlFor="ev-rules" className="field-label">Rules</label>
              <textarea id="ev-rules" rows={2} className="input-field" value={evRules} onChange={(e) => setEvRules(e.target.value)} />
            </div>
            <div className="field-group">
              <label htmlFor="ev-judging" className="field-label">Judging Criteria</label>
              <textarea id="ev-judging" rows={2} className="input-field" value={evJudging} onChange={(e) => setEvJudging(e.target.value)} />
            </div>
            <div className="row-wrap">
              <div className="field-group flex-1">
                <label htmlFor="ev-cn" className="field-label">Coordinator Name</label>
                <input id="ev-cn" className="input-field" value={evCoordName} onChange={(e) => setEvCoordName(e.target.value)} />
              </div>
              <div className="field-group flex-1">
                <label htmlFor="ev-cp" className="field-label">Coordinator Phone</label>
                <input id="ev-cp" type="tel" autoComplete="tel" className="input-field" value={evCoordPhone} onChange={(e) => setEvCoordPhone(e.target.value)} />
              </div>
            </div>
            <div className="row-wrap">
              <button type="submit" className="btn btn-primary btn-sm" disabled={savingEvent}>
                {savingEvent ? 'Saving…' : editingEventId ? 'Update Event' : 'Create Event'}
              </button>
              {editingEventId ? (
                <button
                  type="button"
                  className="btn btn-outline btn-sm"
                  onClick={() => {
                    setEditingEventId(null);
                    setEvId('');
                    setEvTitle('');
                    setEvDesc('');
                    setEvRules('');
                    setEvJudging('');
                    setEvCoordName('');
                    setEvCoordPhone('');
                  }}
                >
                  Cancel
                </button>
              ) : null}
            </div>
          </form>

          <div className="stack-sm">
            {events.map((ev) => (
              <div key={ev.id} className="fest-card fest-card-pad row-between-wrap">
                <div className="stack-xs">
                  <div className="font-bold">{ev.title}</div>
                  <div className="text-xs muted-text">{ev.id} · {ev.category}</div>
                </div>
                <div className="row-wrap">
                  <button
                    type="button"
                    className="btn btn-outline btn-sm"
                    onClick={() => {
                      setEditingEventId(ev.id);
                      setEvId(ev.id);
                      setEvTitle(ev.title);
                      setEvCat(ev.category);
                      setEvDesc(ev.description);
                      setEvRules(ev.rules);
                      setEvJudging(ev.judgingCriteria);
                      setEvCoordName(ev.coordinatorName);
                      setEvCoordPhone(ev.coordinatorPhone);
                    }}
                  >
                    Edit
                  </button>
                  <button
                    type="button"
                    className="btn btn-danger btn-sm"
                    aria-label={`Delete event ${ev.title}`}
                    onClick={() =>
                      setPendingConfirm({
                        message: `Delete event "${ev.title}"? This cannot be undone.`,
                        confirmLabel: 'Delete',
                        action: async () => {
                          try {
                            await adminDeleteEvent(accessToken, ev.id);
                            showToast('Event deleted.', 'success');
                            await refreshRemoteData();
                          } catch (err) {
                            handleErr(err);
                          }
                        },
                      })
                    }
                  >
                    <Trash2 size={14} aria-hidden="true" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      ) : null}

      {/* VENUES TAB (super_admin only) */}
      {activeTab === 'venues' && RoleGuard.canManageAll(staff.role, staff.disabled) ? (
        <div className="stack-sm">
          {venues.map((v) => (
            <div key={v.id} className="fest-card fest-card-pad row-between-wrap">
              <div className="stack-xs">
                <div className="font-bold">{v.name}</div>
                <div className="text-xs muted-text">Status: {v.liveStatus || 'Open'}</div>
              </div>
              <div className="chip-row">
                {VENUE_STATUSES.map((st) => (
                  <button
                    key={st}
                    type="button"
                    className={v.liveStatus === st ? 'chip active' : 'chip'}
                    onClick={async () => {
                      const saveOffline = async () => {
                        await enqueueOfflineItem({
                          kind: 'venue_status',
                          label: `${v.name} → ${st}`,
                          payload: { venueId: v.id, status: st },
                        });
                        showToast(OFFLINE_SAVED_NOTICE, 'warning');
                      };
                      if (!isOnline) {
                        await saveOffline();
                        return;
                      }
                      try {
                        await adminUpdateVenueStatus(accessToken, v.id, st);
                        showToast(`${v.name} set to ${st}`, 'success');
                        await refreshRemoteData();
                      } catch (err) {
                        if (isLikelyOfflineError(err)) {
                          await saveOffline();
                          return;
                        }
                        handleErr(err);
                      }
                    }}
                  >
                    {st}
                  </button>
                ))}
              </div>
            </div>
          ))}
        </div>
      ) : null}

      {/* GALLERY TAB (tech_volunteer upload; super_admin upload + delete) */}
      {activeTab === 'gallery' && RoleGuard.canUploadGallery(staff.role, staff.disabled) ? (
        <div className="stack-md">
          <form className="fest-card fest-card-pad stack-sm" onSubmit={handleUploadGallery}>
            <SectionHeader title="Upload Gallery Photo" />
            <div className="row-wrap">
              <div className="field-group flex-1">
                <label htmlFor="gal-day" className="field-label">Festival Day</label>
                <select
                  id="gal-day"
                  className="input-field"
                  value={galDay}
                  onChange={(e) => setGalDay(Number(e.target.value))}
                >
                  {[1, 2, 3, 4, 5].map((d) => (
                    <option key={d} value={d}>Day {d}</option>
                  ))}
                </select>
              </div>
              <div className="field-group flex-1">
                <label htmlFor="gal-ev" className="field-label">Linked Event (optional)</label>
                <select
                  id="gal-ev"
                  className="input-field"
                  value={galEventId}
                  onChange={(e) => setGalEventId(e.target.value)}
                >
                  <option value="">None</option>
                  {events.map((ev) => (
                    <option key={ev.id} value={ev.id}>{ev.title}</option>
                  ))}
                </select>
              </div>
            </div>
            <div className="field-group">
              <label htmlFor="gal-cap" className="field-label">Caption</label>
              <input
                id="gal-cap"
                className="input-field"
                value={galCaption}
                onChange={(e) => setGalCaption(e.target.value)}
                placeholder="Photo caption…"
              />
            </div>
            <div className="field-group">
              <label htmlFor="gal-file" className="field-label">Photo (JPEG, PNG, WebP)</label>
              <input
                id="gal-file"
                type="file"
                accept="image/jpeg,image/png,image/webp"
                className="input-field"
                aria-describedby="gal-file-hint"
                onChange={(e) => setGalFile(e.target.files?.[0] || null)}
                required
              />
              <span id="gal-file-hint" className="text-xs muted-text">
                Images are automatically compressed before upload.
              </span>
            </div>
            {driveUrl && canEditGallery ? (
              <label className="checkbox-row text-sm">
                <input
                  type="checkbox"
                  checked={galUploadToDrive}
                  onChange={(e) => setGalUploadToDrive(e.target.checked)}
                />
                Also upload to Google Drive gallery
              </label>
            ) : null}
            <button type="submit" className="btn btn-primary btn-sm" disabled={galUploading}>
              <Upload size={14} aria-hidden="true" />
              {galUploading
                ? 'Uploading…'
                : canEditGallery
                  ? 'Upload Photo'
                  : 'Submit for Approval'}
            </button>
          </form>

          {driveUrl && canEditGallery ? (
            <section className="fest-card fest-card-pad stack-sm">
              <div className="row-between-wrap">
                <SectionHeader title="Google Drive Moderation Queue" count={String(driveAdminItems.length)} />
                <button
                  type="button"
                  className="btn btn-outline btn-sm"
                  disabled={driveAdminLoading}
                  onClick={() => loadTabData('gallery')}
                >
                  <RefreshCw size={14} aria-hidden="true" />
                  Refresh Drive
                </button>
              </div>
              {driveAdminLoading ? (
                <p className="text-sm muted-text m-0">Loading Drive items…</p>
              ) : driveAdminItems.length === 0 ? (
                <p className="text-sm muted-text m-0">No items in the Drive moderation queue.</p>
              ) : (
                <div className="gallery-grid">
                  {driveAdminItems.map((item) => (
                    <article key={item.fileId} className="fest-card gallery-card">
                      {item.imageUrl ? (
                        <ResilientImg
                          src={item.imageUrl}
                          alt={item.caption || item.name}
                          className="admin-photo-thumb"
                        />
                      ) : null}
                      <div className="fest-card-pad stack-xs">
                        <div className="row-wrap">
                          <span className={item.approved ? 'pill pill-primary' : 'pill pill-saffron-solid'}>
                            {item.approved ? 'Approved' : 'Pending'}
                          </span>
                          <span className="pill pill-primary">Day {item.day}</span>
                          {item.featured ? <span className="pill pill-saffron-solid">Featured</span> : null}
                        </div>
                        <div className="text-sm font-semibold">{item.caption || item.name}</div>
                      </div>
                    </article>
                  ))}
                </div>
              )}
            </section>
          ) : null}

          {canEditGallery ? (
            <>
              <section className="fest-card fest-card-pad stack-sm">
                <SectionHeader
                  title="Pending approval"
                  count={String(galleryRows.filter((g) => g.status === 'pending').length)}
                />
                {galleryRows.filter((g) => g.status === 'pending').length === 0 ? (
                  <p className="text-sm muted-text m-0">No photos waiting for approval.</p>
                ) : (
                  <div className="gallery-grid">
                    {galleryRows
                      .filter((g) => g.status === 'pending')
                      .map((g) => {
                        const uploader = g.createdBy
                          ? staffRows.find((member) => member.id === g.createdBy)
                          : undefined;
                        const uploaderLabel = uploader
                          ? uploader.displayName || uploader.userId
                          : g.createdBy
                            ? `Unknown (${g.createdBy.slice(0, 8)})`
                            : 'Unknown';
                        const eventTitle = g.eventId
                          ? events.find((ev) => ev.id === g.eventId)?.title || g.eventId
                          : 'No event';
                        return (
                          <article key={g.id} className="fest-card gallery-card">
                            <ResilientImg
                              src={g.imageKey}
                              alt={g.caption || g.title}
                              className="admin-photo-thumb"
                            />
                            <div className="fest-card-pad stack-xs">
                              <div className="row-wrap">
                                <span className="pill pill-saffron-solid">Pending</span>
                                <span className="pill pill-primary">Day {g.day}</span>
                              </div>
                              <div className="text-sm font-semibold">{g.caption || g.title}</div>
                              <div className="text-xs muted-text">Event: {eventTitle}</div>
                              <div className="text-xs muted-text">Uploaded by: {uploaderLabel}</div>
                              <div className="row-wrap">
                                <button
                                  type="button"
                                  className="btn btn-outline btn-sm"
                                  onClick={() => openEditGallery(g)}
                                >
                                  <Pencil size={14} aria-hidden="true" />
                                  Edit
                                </button>
                                <button
                                  type="button"
                                  className="btn btn-primary btn-sm"
                                  disabled={publishingGalleryId === g.id}
                                  onClick={() => void handlePublishGallery(g)}
                                >
                                  <Check size={14} aria-hidden="true" />
                                  {publishingGalleryId === g.id ? 'Publishing…' : 'Publish'}
                                </button>
                                <button
                                  type="button"
                                  className="btn btn-danger btn-sm"
                                  onClick={() =>
                                    setPendingConfirm({
                                      message: `Reject and delete "${g.caption || g.title}"? This removes the photo and file permanently.`,
                                      confirmLabel: 'Reject',
                                      action: async () => {
                                        try {
                                          const result = await deleteGalleryImage(
                                            accessToken,
                                            g.id,
                                            g.storagePath,
                                            g.imageKey,
                                            driveUrl,
                                          );
                                          if (result?.driveWarning) {
                                            showToast(result.driveWarning, 'warning');
                                          } else {
                                            showToast('Pending photo rejected and deleted.', 'success');
                                          }
                                          await loadTabData('gallery');
                                          await refreshRemoteData();
                                        } catch (err) {
                                          handleErr(err);
                                        }
                                      },
                                    })
                                  }
                                >
                                  <Trash2 size={14} aria-hidden="true" />
                                  Reject
                                </button>
                              </div>
                            </div>
                          </article>
                        );
                      })}
                  </div>
                )}
              </section>

              <section className="stack-sm">
                <SectionHeader
                  title="Published Photos"
                  count={String(galleryRows.filter((g) => g.status !== 'pending').length)}
                />
                <div className="gallery-grid">
                  {galleryRows
                    .filter((g) => g.status !== 'pending')
                    .map((g) => (
                      <article key={g.id} className="fest-card gallery-card">
                        <ResilientImg src={g.imageKey} alt={g.caption || g.title} className="admin-photo-thumb" />
                        <div className="fest-card-pad stack-xs">
                          <div className="row-wrap">
                            <span className="pill pill-primary">Day {g.day}</span>
                            {g.featured ? <span className="pill pill-saffron-solid">Featured</span> : null}
                            {g.eventId ? (
                              <span className="text-xs font-semibold text-primary">
                                {events.find((ev) => ev.id === g.eventId)?.title || g.eventId}
                              </span>
                            ) : null}
                          </div>
                          <div className="text-sm font-semibold">{g.caption || g.title}</div>
                          <div className="row-wrap">
                            <button
                              type="button"
                              className={g.featured ? 'btn btn-primary btn-sm' : 'btn btn-outline btn-sm'}
                              onClick={async () => {
                                try {
                                  await setGalleryImageFeatured(accessToken, g.id, !g.featured);
                                  showToast(
                                    !g.featured
                                      ? 'Photo featured in Festival Spirit.'
                                      : 'Photo removed from Festival Spirit.',
                                    'success',
                                  );
                                  await loadTabData('gallery');
                                  await refreshRemoteData();
                                } catch (err) {
                                  handleErr(err);
                                }
                              }}
                            >
                              <Star size={14} aria-hidden="true" />
                              {g.featured ? 'Featured' : 'Feature in Festival Spirit'}
                            </button>
                            <button
                              type="button"
                              className="btn btn-outline btn-sm"
                              onClick={() => openEditGallery(g)}
                            >
                              <Pencil size={14} aria-hidden="true" />
                              Edit
                            </button>
                            {canDeleteGallery ? (
                              <button
                                type="button"
                                className="btn btn-danger btn-sm"
                                onClick={() =>
                                  setPendingConfirm({
                                    message: `Delete gallery photo "${g.caption || g.title}"? This cannot be undone.`,
                                    confirmLabel: 'Delete',
                                    action: async () => {
                                      try {
                                        const result = await deleteGalleryImage(
                                          accessToken,
                                          g.id,
                                          g.storagePath,
                                          g.imageKey,
                                          driveUrl,
                                        );
                                        if (result?.driveWarning) {
                                          showToast(result.driveWarning, 'warning');
                                        } else {
                                          showToast('Gallery photo deleted.', 'success');
                                        }
                                        await loadTabData('gallery');
                                        await refreshRemoteData();
                                      } catch (err) {
                                        handleErr(err);
                                      }
                                    },
                                  })
                                }
                              >
                                <Trash2 size={14} aria-hidden="true" />
                                Delete
                              </button>
                            ) : null}
                          </div>
                        </div>
                      </article>
                    ))}
                </div>
              </section>
            </>
          ) : (
            <section className="stack-sm">
              <SectionHeader
                title="My Uploads"
                count={String(galleryRows.filter((g) => g.createdBy === staff.id).length)}
              />
              {galleryRows.filter((g) => g.createdBy === staff.id).length === 0 ? (
                <p className="text-sm muted-text m-0">You have not uploaded any photos yet.</p>
              ) : (
                <div className="gallery-grid">
                  {galleryRows
                    .filter((g) => g.createdBy === staff.id)
                    .map((g) => {
                      const isPending = g.status === 'pending';
                      return (
                        <article key={g.id} className="fest-card gallery-card">
                          <ResilientImg src={g.imageKey} alt={g.caption || g.title} className="admin-photo-thumb" />
                          <div className="fest-card-pad stack-xs">
                            <div className="row-wrap">
                              <span className={isPending ? 'pill pill-saffron-solid' : 'pill pill-primary'}>
                                {isPending ? 'Pending' : 'Published'}
                              </span>
                              <span className="pill pill-primary">Day {g.day}</span>
                            </div>
                            {g.eventId ? (
                              <span className="text-xs font-semibold text-primary">
                                {events.find((ev) => ev.id === g.eventId)?.title || g.eventId}
                              </span>
                            ) : null}
                            <div className="text-sm font-semibold">{g.caption || g.title}</div>
                          </div>
                        </article>
                      );
                    })}
                </div>
              )}
            </section>
          )}

          <Modal
            open={Boolean(editingGalleryRow) && canEditGallery}
            title="Edit Gallery Photo"
            onClose={() => {
              if (!editGalSaving) setEditingGalleryRow(null);
            }}
          >
            <form className="stack-sm" onSubmit={handleSaveGalleryEdit}>
              <div className="field-group">
                <label htmlFor="edit-gal-cap" className="field-label">Caption</label>
                <input
                  id="edit-gal-cap"
                  className="input-field"
                  value={editGalCaption}
                  onChange={(e) => setEditGalCaption(e.target.value)}
                  placeholder="Photo caption…"
                />
              </div>
              <div className="row-wrap">
                <div className="field-group flex-1">
                  <label htmlFor="edit-gal-day" className="field-label">Festival Day</label>
                  <select
                    id="edit-gal-day"
                    className="input-field"
                    value={editGalDay}
                    onChange={(e) => setEditGalDay(Number(e.target.value))}
                  >
                    {[1, 2, 3, 4, 5].map((d) => (
                      <option key={d} value={d}>Day {d}</option>
                    ))}
                  </select>
                </div>
                <div className="field-group flex-1">
                  <label htmlFor="edit-gal-ev" className="field-label">Event</label>
                  <select
                    id="edit-gal-ev"
                    className="input-field"
                    value={editGalEventId}
                    onChange={(e) => setEditGalEventId(e.target.value)}
                  >
                    <option value="">No event</option>
                    {events.map((ev) => (
                      <option key={ev.id} value={ev.id}>{ev.title}</option>
                    ))}
                  </select>
                </div>
              </div>
              <div className="row-wrap">
                <button type="submit" className="btn btn-primary btn-sm" disabled={editGalSaving}>
                  {editGalSaving ? 'Saving…' : 'Save'}
                </button>
                <button
                  type="button"
                  className="btn btn-outline btn-sm"
                  disabled={editGalSaving}
                  onClick={() => setEditingGalleryRow(null)}
                >
                  Cancel
                </button>
              </div>
            </form>
          </Modal>
        </div>
      ) : null}

      {/* LOST & FOUND TAB (volunteer/organiser view; super_admin moderate + delete) */}
      {activeTab === 'lost_found' && RoleGuard.canViewLostFound(staff.role, staff.disabled) ? (
        <div className="stack-md">
          <SectionHeader title="Lost & Found Reports" count={String(lfItems.length)} />
          {lfItems.length === 0 ? (
            <div className="fest-card fest-card-muted empty-state">No reports submitted yet.</div>
          ) : (
            <div className="admin-cards-grid">
              {lfItems.map((it) => (
                <div key={it.id} className="fest-card fest-card-pad stack-xs">
                  <div className="row-between-wrap">
                    <span className={it.kind === 'found' ? 'lf-found-badge' : 'text-danger font-bold'}>
                      {it.kind.toUpperCase()}
                    </span>
                    <span className={`status-badge-${it.status}`}>{it.status.toUpperCase()}</span>
                  </div>
                  {it.signedPhotoUrl ? (
                    <ResilientImg src={it.signedPhotoUrl} alt={it.item || it.description} className="admin-photo-thumb" />
                  ) : null}
                  {it.item ? <div className="font-bold">{it.item}</div> : null}
                  <div className="text-sm">{it.description}</div>
                  <div className="text-xs muted-text">
                    Place: {it.place}
                    {it.itemDate ? ` · Date: ${formatIsoDate(it.itemDate)}` : ''}
                  </div>
                  {it.reporterName || it.reporterPhone ? (
                    <div className="text-xs muted-text">
                      Contact: {it.reporterName}{' '}
                      {it.reporterPhone ? (
                        <a href={safeTelHref(it.reporterPhone)} className="text-link">
                          {it.reporterPhone}
                        </a>
                      ) : null}
                    </div>
                  ) : null}
                  {canManageLf ? (
                    <div className="row-wrap mt-xs">
                      {(['open', 'returned', 'hidden'] as const).map((st) => (
                        <button
                          key={st}
                          type="button"
                          className={it.status === st ? 'chip active' : 'chip'}
                          onClick={async () => {
                            try {
                              await adminUpdateLostFoundStatus(accessToken, it.id, st);
                              showToast(`Status set to ${st}.`, 'success');
                              await loadTabData('lost_found');
                            } catch (err) {
                              handleErr(err);
                            }
                          }}
                        >
                          {st}
                        </button>
                      ))}
                      <button
                        type="button"
                        className="btn btn-danger btn-sm"
                        aria-label={`Delete Lost & Found report ${it.item || it.description}`}
                        onClick={() =>
                          setPendingConfirm({
                            message: `Delete Lost & Found report "${it.item || it.description}"? This cannot be undone.`,
                            confirmLabel: 'Delete',
                            action: async () => {
                              try {
                                const res = await adminDeleteLostFound(accessToken, it.id, it.photoPath, driveUrl);
                                if (res?.driveWarning) {
                                  showToast(res.driveWarning, 'error');
                                } else {
                                  showToast('Report deleted.', 'success');
                                }
                                await loadTabData('lost_found');
                              } catch (err) {
                                handleErr(err);
                              }
                            },
                          })
                        }
                      >
                        <Trash2 size={14} aria-hidden="true" />
                      </button>
                    </div>
                  ) : null}
                </div>
              ))}
            </div>
          )}
        </div>
      ) : null}

      {/* QUERIES TAB (all staff can view; only super_admin can respond or delete) */}
      {activeTab === 'queries' && RoleGuard.canViewQueries(staff.role, staff.disabled) ? (
        <div className="stack-md">
          <SectionHeader title="Participant Helpdesk Queries" count={String(helpQueries.length)} />
          {helpQueries.length === 0 ? (
            <div className="fest-card fest-card-muted empty-state">No helpdesk queries submitted yet.</div>
          ) : (
            <div className="admin-cards-grid">
              {helpQueries.map((q) => (
                <div key={q.id} className="fest-card fest-card-pad stack-xs">
                  <div className="row-between-wrap">
                    <div className="row-wrap">
                      <span className={q.status === 'resolved' ? 'pill pill-secondary' : 'pill pill-saffron-solid'}>
                        {q.status.toUpperCase()}
                      </span>
                      <span className="pill pill-primary">{q.category}</span>
                    </div>
                    <span className="text-xs muted-text">{formatDisplayDate(q.createdAt)}</span>
                  </div>
                  <div className="font-bold text-sm">
                    {q.name}
                    {q.university ? ` · ${q.university}` : ''}
                  </div>
                  <p className="m-0 text-sm pre-wrap">{q.message}</p>
                  {q.phone ? (
                    <div>
                      <a href={safeTelHref(q.phone)} className="text-link text-xs">
                        {q.phone}
                      </a>
                    </div>
                  ) : null}
                  {canManageQueries ? (
                    <div className="row-wrap">
                      <button
                        type="button"
                        className="btn btn-outline btn-sm"
                        onClick={async () => {
                          try {
                            const nextStatus = q.status === 'resolved' ? 'open' : 'resolved';
                            await adminUpdateHelpQueryStatus(accessToken, q.id, nextStatus);
                            showToast(`Query marked ${nextStatus}.`, 'success');
                            await loadTabData('queries');
                          } catch (err) {
                            handleErr(err);
                          }
                        }}
                      >
                        <Check size={14} aria-hidden="true" />
                        {q.status === 'resolved' ? 'Re-open' : 'Mark Resolved'}
                      </button>
                      <button
                        type="button"
                        className="btn btn-danger btn-sm"
                        onClick={() =>
                          setPendingConfirm({
                            message: `Delete query from "${q.name}"?`,
                            confirmLabel: 'Delete',
                            action: async () => {
                              try {
                                await adminDeleteHelpQuery(accessToken, q.id);
                                showToast('Query deleted.', 'success');
                                await loadTabData('queries');
                              } catch (err) {
                                handleErr(err);
                              }
                            },
                          })
                        }
                      >
                        <Trash2 size={14} aria-hidden="true" />
                        Delete
                      </button>
                    </div>
                  ) : null}
                </div>
              ))}
            </div>
          )}
        </div>
      ) : null}

      {/* BUG REPORTS TAB (super_admin only) */}
      {activeTab === 'bug_reports' && RoleGuard.canManageBugReports(staff.role, staff.disabled) ? (
        <div className="stack-md">
          <SectionHeader title="Bug Reports" count={String(bugReports.length)} />
          {bugReports.length === 0 ? (
            <div className="fest-card fest-card-muted empty-state">No bug reports submitted yet.</div>
          ) : (
            <div className="admin-cards-grid">
              {bugReports.map((b) => (
                <div key={b.id} className="fest-card fest-card-pad stack-xs">
                  <div className="row-between-wrap">
                    <span className={b.status === 'resolved' ? 'pill pill-secondary' : 'pill pill-saffron-solid'}>
                      {b.status.toUpperCase()}
                    </span>
                    <span className="text-xs muted-text">{formatDisplayDate(b.createdAt)}</span>
                  </div>
                  <div className="font-bold text-sm">{b.summary}</div>
                  <p className="m-0 text-sm pre-wrap">{b.description}</p>
                  {b.pageUrl ? (
                    <div className="text-xs muted-text">
                      Page: <strong>{b.pageUrl}</strong>
                    </div>
                  ) : null}
                  {b.reporterName || b.reporterContact ? (
                    <div className="text-xs muted-text">
                      {b.reporterName ? `From: ${b.reporterName}` : 'From: Anonymous'}
                      {b.reporterContact ? ` · ${b.reporterContact}` : ''}
                    </div>
                  ) : null}
                  {b.deviceInfo ? (
                    <div className="text-xs muted-text">Device: {b.deviceInfo}</div>
                  ) : null}
                  <div className="row-wrap">
                    <button
                      type="button"
                      className="btn btn-outline btn-sm"
                      onClick={async () => {
                        try {
                          const nextStatus = b.status === 'resolved' ? 'open' : 'resolved';
                          await adminUpdateBugReportStatus(accessToken, b.id, nextStatus);
                          showToast(`Bug report marked ${nextStatus}.`, 'success');
                          await loadTabData('bug_reports');
                        } catch (err) {
                          handleErr(err);
                        }
                      }}
                    >
                      <Check size={14} aria-hidden="true" />
                      {b.status === 'resolved' ? 'Re-open' : 'Mark Resolved'}
                    </button>
                    <button
                      type="button"
                      className="btn btn-danger btn-sm"
                      onClick={() =>
                        setPendingConfirm({
                          message: `Delete bug report "${b.summary}"?`,
                          confirmLabel: 'Delete',
                          action: async () => {
                            try {
                              await adminDeleteBugReport(accessToken, b.id);
                              showToast('Bug report deleted.', 'success');
                              await loadTabData('bug_reports');
                            } catch (err) {
                              handleErr(err);
                            }
                          },
                        })
                      }
                    >
                      <Trash2 size={14} aria-hidden="true" />
                      Delete
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      ) : null}

      {/* CONTACTS & DRIVE CONFIG TAB (super_admin only) */}
      {activeTab === 'contacts' && RoleGuard.canManageAll(staff.role, staff.disabled) ? (
        <div className="stack-md">
          <form
            className="fest-card fest-card-pad stack-sm"
            onSubmit={async (e) => {
              e.preventDefault();
              if (savingLiveUrl) return;
              const trimmed = youtubeLiveInput.trim();
              if (trimmed && !extractYouTubeVideoId(trimmed)) {
                showToast('Enter a valid YouTube live or video link (youtube.com/live/..., watch?v=..., or youtu.be/...).', 'warning');
                return;
              }
              setSavingLiveUrl(true);
              try {
                await adminSaveYouTubeLiveUrl(accessToken, trimmed);
                setYoutubeLiveUrl(trimmed);
                showToast(trimmed ? 'YouTube Live stream link saved.' : 'YouTube Live stream turned off.', 'success');
                await refreshRemoteData();
              } catch (err) {
                handleErr(err);
              } finally {
                setSavingLiveUrl(false);
              }
            }}
          >
            <div className="row-between-wrap">
              <SectionHeader title="Home Page YouTube Live Stream" />
              <span className={youtubeWatchUrl(youtubeLiveUrl) ? 'pill pill-primary' : 'pill pill-secondary'}>
                {youtubeWatchUrl(youtubeLiveUrl) ? 'Live on Home' : 'Off'}
              </span>
            </div>
            <p className="text-xs muted-text m-0">
              Paste a YouTube Live or video link to show a live player banner on the home page. Leave empty or click Turn Off to hide it.
            </p>
            <div className="field-group">
              <label htmlFor="admin-yt-url" className="field-label">YouTube Live URL</label>
              <input
                id="admin-yt-url"
                type="url"
                className="input-field"
                placeholder="https://www.youtube.com/live/VIDEO_ID or https://youtu.be/VIDEO_ID"
                value={youtubeLiveInput}
                onChange={(e) => setYoutubeLiveInput(e.target.value)}
              />
            </div>
            <div className="row-wrap">
              <button type="submit" className="btn btn-primary btn-sm" disabled={savingLiveUrl}>
                {savingLiveUrl ? 'Saving…' : 'Save Stream Link'}
              </button>
              <button
                type="button"
                className="btn btn-outline btn-sm"
                disabled={savingLiveUrl || !youtubeLiveUrl}
                onClick={async () => {
                  setSavingLiveUrl(true);
                  try {
                    await adminSaveYouTubeLiveUrl(accessToken, '');
                    setYoutubeLiveUrl('');
                    setYoutubeLiveInput('');
                    showToast('YouTube Live stream turned off.', 'success');
                    await refreshRemoteData();
                  } catch (err) {
                    handleErr(err);
                  } finally {
                    setSavingLiveUrl(false);
                  }
                }}
              >
                Turn Off / Clear
              </button>
              {youtubeWatchUrl(youtubeLiveUrl) ? (
                <a
                  href={youtubeWatchUrl(youtubeLiveUrl)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="btn btn-outline btn-sm"
                >
                  <ExternalLink size={14} aria-hidden="true" />
                  Open on YouTube
                </a>
              ) : null}
            </div>
          </form>

          <form
            className="fest-card fest-card-pad stack-sm"
            onSubmit={async (e) => {
              e.preventDefault();
              if (savingDriveUrl) return;
              const trimmedDrive = driveUrlInput.trim();
              if (trimmedDrive && !safeAppsScriptUrl(trimmedDrive)) {
                showToast(
                  'Drive URL must start with https://script.google.com/macros/s/',
                  'error',
                );
                return;
              }
              setSavingDriveUrl(true);
              try {
                await adminSaveDriveUrl(accessToken, trimmedDrive);
                showToast('Drive gallery URL saved.', 'success');
                await refreshRemoteData();
              } catch (err) {
                handleErr(err);
              } finally {
                setSavingDriveUrl(false);
              }
            }}
          >
            <SectionHeader title="Google Drive Gallery Feed URL" />
            <div className="field-group">
              <label htmlFor="admin-drive-url" className="field-label">Apps Script Feed URL</label>
              <input
                id="admin-drive-url"
                type="url"
                className="input-field"
                placeholder="https://script.google.com/macros/s/.../exec"
                value={driveUrlInput}
                onChange={(e) => setDriveUrlInput(e.target.value)}
              />
            </div>
            <button type="submit" className="btn btn-primary btn-sm" disabled={savingDriveUrl}>
              {savingDriveUrl ? 'Saving…' : 'Save Drive URL'}
            </button>
          </form>

          <form
            className="fest-card fest-card-pad stack-sm"
            onSubmit={async (e) => {
              e.preventDefault();
              if (savingContact) return;
              setSavingContact(true);
              const nextId = contactId || `contact-${Date.now()}`;
              const saveOffline = async () => {
                await enqueueOfflineItem({
                  kind: 'contact_save',
                  label: `Contact: ${contactLabel.trim()}`,
                  payload: {
                    id: nextId,
                    label: contactLabel,
                    phone: contactPhone,
                    position: contactPos,
                    isNew: !contactId,
                  },
                });
                setContactId('');
                setContactLabel('');
                setContactPhone('');
                setContactPos(1);
                showToast(OFFLINE_SAVED_NOTICE, 'warning');
              };
              if (!isOnline) {
                try {
                  await saveOffline();
                } catch (err) {
                  handleErr(err);
                } finally {
                  setSavingContact(false);
                }
                return;
              }
              try {
                await adminSaveContact(
                  accessToken,
                  {
                    id: nextId,
                    label: contactLabel,
                    phone: contactPhone,
                    position: contactPos,
                  },
                  !contactId,
                );
                setContactId('');
                setContactLabel('');
                setContactPhone('');
                setContactPos(1);
                showToast('Contact saved.', 'success');
                await refreshRemoteData();
              } catch (err) {
                if (isLikelyOfflineError(err)) {
                  try {
                    await saveOffline();
                    return;
                  } catch {
                    // fall through
                  }
                }
                handleErr(err);
              } finally {
                setSavingContact(false);
              }
            }}
          >
            <SectionHeader title="Festival Emergency Contacts" />
            <div className="row-wrap">
              <div className="field-group flex-1">
                <label htmlFor="c-label" className="field-label">Label</label>
                <input
                  id="c-label"
                  className="input-field"
                  placeholder="Label"
                  value={contactLabel}
                  onChange={(e) => setContactLabel(e.target.value)}
                  required
                />
              </div>
              <div className="field-group flex-1">
                <label htmlFor="c-phone" className="field-label">Phone</label>
                <input
                  id="c-phone"
                  type="tel"
                  autoComplete="tel"
                  className="input-field"
                  placeholder="Phone"
                  value={contactPhone}
                  onChange={(e) => setContactPhone(e.target.value)}
                  required
                />
              </div>
              <div className="field-group">
                <label htmlFor="c-pos" className="field-label">Order</label>
                <input
                  id="c-pos"
                  type="number"
                  className="input-field"
                  min={1}
                  value={contactPos}
                  onChange={(e) => setContactPos(Number(e.target.value))}
                />
              </div>
            </div>
            <button type="submit" className="btn btn-primary btn-sm" disabled={savingContact}>
              {savingContact ? 'Saving…' : 'Save Contact'}
            </button>
          </form>

          <div className="stack-sm">
            {emergencyContacts.map((c) => (
              <div key={c.id} className="fest-card fest-card-pad row-between">
                <div>
                  <div className="font-bold">{c.label}</div>
                  <div className="text-sm muted-text">{c.phone}</div>
                </div>
                <button
                  type="button"
                  className="btn btn-danger btn-sm"
                  aria-label={`Delete contact ${c.label}`}
                  onClick={() =>
                    setPendingConfirm({
                      message: `Delete contact "${c.label}"? This cannot be undone.`,
                      confirmLabel: 'Delete',
                      action: async () => {
                        try {
                          await adminDeleteContact(accessToken, c.id);
                          showToast('Contact deleted.', 'success');
                          await refreshRemoteData();
                        } catch (err) {
                          handleErr(err);
                        }
                      },
                    })
                  }
                >
                  <Trash2 size={14} aria-hidden="true" />
                </button>
              </div>
            ))}
          </div>
        </div>
      ) : null}

      {/* STAFF TAB (super_admin only) */}
      {activeTab === 'staff' && RoleGuard.canManageStaff(staff.role, staff.disabled) ? (
        <div className="stack-md">
          <form className="fest-card fest-card-pad stack-sm" onSubmit={handleCreateStaff}>
            <SectionHeader title="Create Staff Account" />
            <div className="row-wrap">
              <div className="field-group flex-1">
                <label htmlFor="st-user-id" className="field-label">User ID</label>
                <input
                  id="st-user-id"
                  className="input-field"
                  placeholder="User ID (e.g. org_01)"
                  value={newStaffUserId}
                  onChange={(e) => setNewStaffUserId(e.target.value)}
                  required
                />
              </div>
              <div className="field-group flex-1">
                <label htmlFor="st-name" className="field-label">Display Name</label>
                <input
                  id="st-name"
                  className="input-field"
                  placeholder="Display Name"
                  value={newStaffDisplayName}
                  onChange={(e) => setNewStaffDisplayName(e.target.value)}
                  required
                />
              </div>
            </div>
            <div className="row-wrap">
              <div className="field-group flex-1">
                <label htmlFor="st-pw" className="field-label">Temporary Password</label>
                <input
                  id="st-pw"
                  type="password"
                  className="input-field"
                  autoComplete="new-password"
                  placeholder="Min 8 chars, letters + digits"
                  minLength={8}
                  value={newStaffPassword}
                  onChange={(e) => setNewStaffPassword(e.target.value)}
                  required
                />
              </div>
              <div className="field-group flex-1">
                <label htmlFor="st-role" className="field-label">Role</label>
                <select
                  id="st-role"
                  className="input-field"
                  value={newStaffRole}
                  onChange={(e) => setNewStaffRole(e.target.value as StaffRole)}
                >
                  {ROLE_OPTIONS.map((r) => (
                    <option key={r} value={r}>{r}</option>
                  ))}
                </select>
              </div>
            </div>
            <button type="submit" className="btn btn-primary btn-sm" disabled={creatingStaff}>
              {creatingStaff ? 'Creating…' : 'Create Staff'}
            </button>
          </form>

          {resetTargetId ? (
            <form className="fest-card fest-card-pad stack-sm" onSubmit={handleResetPassword}>
              <SectionHeader title="Reset Staff Password" />
              <div className="field-group">
                <label htmlFor="st-reset-pw" className="field-label">New Password</label>
                <input
                  id="st-reset-pw"
                  type="password"
                  className="input-field"
                  autoComplete="new-password"
                  placeholder="New password (8+ chars, letters & numbers)"
                  minLength={8}
                  value={resetPwValue}
                  onChange={(e) => setResetPwValue(e.target.value)}
                  required
                />
              </div>
              <div className="row-wrap">
                <button type="submit" className="btn btn-primary btn-sm" disabled={resettingPw}>
                  {resettingPw ? 'Resetting…' : 'Confirm Reset'}
                </button>
                <button
                  type="button"
                  className="btn btn-outline btn-sm"
                  onClick={() => {
                    setResetTargetId(null);
                    setResetPwValue('');
                  }}
                >
                  Cancel
                </button>
              </div>
            </form>
          ) : null}

          <div className="table-scroll">
            <table className="data-table">
              <thead>
                <tr>
                  <th>User ID</th>
                  <th>Name</th>
                  <th>Role</th>
                  <th>Status</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {staffRows.map((row) => (
                  <tr key={row.id}>
                    <td>{row.userId}</td>
                    <td>{row.displayName}</td>
                    <td>{row.role}</td>
                    <td>{row.disabled ? 'Disabled' : 'Active'}</td>
                    <td>
                      <div className="row-wrap">
                        <button
                          type="button"
                          className="btn btn-outline btn-sm"
                          disabled={row.id === staff.id}
                          onClick={async () => {
                            if (!row.disabled) {
                              setPendingConfirm({
                                message: `Disable staff account "${row.displayName} (${row.userId})"? They will not be able to sign in until re-enabled.`,
                                confirmLabel: 'Disable',
                                action: async () => {
                                  try {
                                    await adminUpdateStaffAccount(accessToken, row.id, {
                                      disabled: true,
                                    });
                                    showToast('Account disabled.', 'success');
                                    await loadTabData('staff');
                                  } catch (err) {
                                    handleErr(err);
                                  }
                                },
                              });
                              return;
                            }
                            try {
                              await adminUpdateStaffAccount(accessToken, row.id, {
                                disabled: false,
                              });
                              showToast('Account enabled.', 'success');
                              await loadTabData('staff');
                            } catch (err) {
                              handleErr(err);
                            }
                          }}
                        >
                          {row.disabled ? 'Enable' : 'Disable'}
                        </button>
                        <button
                          type="button"
                          className="btn btn-outline btn-sm"
                          onClick={() => {
                            setResetTargetId(row.id);
                            setResetPwValue('');
                          }}
                        >
                          Reset PW
                        </button>
                        {row.id !== staff.id ? (
                          <button
                            type="button"
                            className="btn btn-danger btn-sm"
                            onClick={() =>
                              setPendingConfirm({
                                message: `Delete staff account "${row.displayName} (${row.userId})"? This cannot be undone.`,
                                confirmLabel: 'Delete',
                                action: async () => {
                                  try {
                                    await adminDeleteStaffAccount(accessToken, row.id);
                                    showToast('Staff account deleted.', 'success');
                                    await loadTabData('staff');
                                  } catch (err) {
                                    handleErr(err);
                                  }
                                },
                              })
                            }
                          >
                            Delete
                          </button>
                        ) : null}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ) : null}

      {/* AUDIT LOG TAB (super_admin only) */}
      {activeTab === 'audit' && RoleGuard.canManageAll(staff.role, staff.disabled) ? (
        <AuditLogTable
          rows={auditRows}
          staffRows={staffRows}
          performances={auditPerformances}
          events={events}
          venues={venues}
          loading={loadingTab}
        />
      ) : null}
      <ConfirmDialog
        open={Boolean(pendingConfirm)}
        message={pendingConfirm?.message || ''}
        confirmLabel={pendingConfirm?.confirmLabel || 'Delete'}
        busy={confirmBusy}
        onConfirm={runConfirmedAction}
        onCancel={() => {
          if (!confirmBusy) setPendingConfirm(null);
        }}
      />
    </div>
  );
}

interface AuditLogTableProps {
  rows: AuditLogRow[];
  staffRows: StaffAccountRow[];
  performances: AuditPerformanceLabel[];
  events: Array<{ id: string; title: string }>;
  venues: Array<{ id: string; name: string }>;
  loading: boolean;
}

function AuditLogTable({
  rows,
  staffRows,
  performances,
  events,
  venues,
  loading,
}: AuditLogTableProps) {
  const staffById = useMemo(
    () => new Map(staffRows.map((member) => [member.id, member])),
    [staffRows],
  );
  const perfById = useMemo(
    () => new Map(performances.map((perf) => [perf.id, perf])),
    [performances],
  );
  const eventById = useMemo(
    () => new Map(events.map((ev) => [ev.id, ev])),
    [events],
  );
  const venueById = useMemo(
    () => new Map(venues.map((v) => [v.id, v])),
    [venues],
  );
  const sortedRows = useMemo(
    () =>
      [...rows].sort(
        (a, b) => (Date.parse(b.createdAt) || 0) - (Date.parse(a.createdAt) || 0),
      ),
    [rows],
  );

  const renderDeleted = (id: string) => (
    <span className="audit-deleted">
      Deleted item (<span className="info-line-value">{shortAuditId(id)}</span>)
    </span>
  );

  const renderActor = (actorId: string | null) => {
    if (!actorId) return <span className="audit-deleted">System</span>;
    const actor = staffById.get(actorId);
    if (!actor) return renderDeleted(actorId);
    return (
      <>
        <span className="audit-primary">{actor.displayName || actor.userId}</span>
        <span className="audit-meta">{formatRoleLabel(actor.role)}</span>
      </>
    );
  };

  const renderTarget = (row: AuditLogRow) => {
    const target = row.target ? String(row.target) : '';
    const details = row.details || {};

    if (row.action === 'set_team_status') {
      const perf = target ? perfById.get(target) : undefined;
      const eventId =
        typeof details.event_id === 'string' && details.event_id
          ? details.event_id
          : perf?.eventId || '';
      const event = eventId ? eventById.get(eventId) : undefined;
      const statusLabel = formatStatusLabel(details.status);
      const metaParts = [
        event ? event.title : '',
        statusLabel ? `New status: ${statusLabel}` : '',
      ].filter(Boolean);

      return (
        <>
          {perf ? (
            <span className="audit-primary">{perf.universityName}</span>
          ) : target ? (
            renderDeleted(target)
          ) : (
            <span className="audit-deleted">—</span>
          )}
          {metaParts.length > 0 ? (
            <span className="audit-meta">{metaParts.join(' · ')}</span>
          ) : null}
        </>
      );
    }

    if (row.action === 'start_next_team') {
      const event = target ? eventById.get(target) : undefined;
      const nextId =
        typeof details.next_performance_id === 'string' ? details.next_performance_id : '';
      const nextPerf = nextId ? perfById.get(nextId) : undefined;

      return (
        <>
          {event ? (
            <span className="audit-primary">{event.title}</span>
          ) : target ? (
            renderDeleted(target)
          ) : (
            <span className="audit-deleted">—</span>
          )}
          {nextPerf ? (
            <span className="audit-meta">Next: {nextPerf.universityName}</span>
          ) : nextId ? (
            <span className="audit-meta">Next: {renderDeleted(nextId)}</span>
          ) : null}
        </>
      );
    }

    if (row.action === 'reorder_performances') {
      const event = target ? eventById.get(target) : undefined;
      const count = typeof details.count === 'number' ? details.count : null;
      return (
        <>
          {event ? (
            <span className="audit-primary">{event.title}</span>
          ) : target ? (
            renderDeleted(target)
          ) : (
            <span className="audit-deleted">—</span>
          )}
          {count != null ? (
            <span className="audit-meta">
              {count} {count === 1 ? 'team' : 'teams'}
            </span>
          ) : null}
        </>
      );
    }

    if (row.action === 'reorder_slots') {
      const venue = target ? venueById.get(target) : undefined;
      const day = typeof details.day === 'number' ? details.day : null;
      const count = typeof details.count === 'number' ? details.count : null;
      const metaParts = [
        day != null ? `Day ${day}` : '',
        count != null ? `${count} ${count === 1 ? 'slot' : 'slots'}` : '',
      ].filter(Boolean);
      return (
        <>
          {venue ? (
            <span className="audit-primary">{venue.name}</span>
          ) : target ? (
            renderDeleted(target)
          ) : (
            <span className="audit-deleted">—</span>
          )}
          {metaParts.length > 0 ? (
            <span className="audit-meta">{metaParts.join(' · ')}</span>
          ) : null}
        </>
      );
    }

    if (
      row.action === 'create_staff_account' ||
      row.action === 'reset_staff_password' ||
      row.action === 'delete_staff_account'
    ) {
      const member = target ? staffById.get(target) : undefined;
      const detailUserId = typeof details.user_id === 'string' ? details.user_id : '';
      const detailRole = typeof details.role === 'string' ? formatRoleLabel(details.role) : '';
      const metaParts = member
        ? [formatRoleLabel(member.role) || detailRole].filter(Boolean)
        : [detailUserId ? `ID: ${detailUserId}` : '', detailRole].filter(Boolean);

      return (
        <>
          {member ? (
            <span className="audit-primary">{member.displayName || member.userId}</span>
          ) : target ? (
            renderDeleted(target)
          ) : (
            <span className="audit-deleted">—</span>
          )}
          {metaParts.length > 0 ? (
            <span className="audit-meta">{metaParts.join(' · ')}</span>
          ) : null}
        </>
      );
    }

    if (!target) return <span className="audit-deleted">—</span>;

    const member = staffById.get(target);
    if (member) {
      return (
        <>
          <span className="audit-primary">{member.displayName || member.userId}</span>
          <span className="audit-meta">{formatRoleLabel(member.role)}</span>
        </>
      );
    }
    const perf = perfById.get(target);
    if (perf) {
      const event = eventById.get(perf.eventId);
      return (
        <>
          <span className="audit-primary">{perf.universityName}</span>
          {event ? <span className="audit-meta">{event.title}</span> : null}
        </>
      );
    }
    const event = eventById.get(target);
    if (event) return <span className="audit-primary">{event.title}</span>;
    const venue = venueById.get(target);
    if (venue) return <span className="audit-primary">{venue.name}</span>;

    return renderDeleted(target);
  };

  return (
    <div className="table-scroll audit-log-box">
      <table className="data-table audit-log-table">
        <thead>
          <tr>
            <th>Time</th>
            <th>Done by</th>
            <th>Action</th>
            <th>Target</th>
          </tr>
        </thead>
        <tbody>
          {sortedRows.length === 0 ? (
            <tr>
              <td colSpan={4} className="audit-deleted">
                {loading ? 'Loading audit log…' : 'No audit entries yet.'}
              </td>
            </tr>
          ) : (
            sortedRows.map((row) => (
              <tr key={row.id}>
                <td className="audit-time">{formatDisplayDate(row.createdAt)}</td>
                <td>{renderActor(row.actorId)}</td>
                <td>{formatAuditAction(row.action)}</td>
                <td>{renderTarget(row)}</td>
              </tr>
            ))
          )}
        </tbody>
      </table>
    </div>
  );
}
