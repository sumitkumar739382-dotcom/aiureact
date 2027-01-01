import React, { useCallback, useEffect, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  CheckCircle2,
  FastForward,
  Play,
  Plus,
  RefreshCw,
  RotateCcw,
  Trash2,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import {
  adminCreatePerformance,
  adminDeletePerformance,
  adminReorderPerformances,
  adminSetTeamStatus,
  adminStartNextTeam,
  adminUpdatePerformance,
  fetchPerformancesByEvent,
  translateSupabaseError,
} from '../services/api';
import type { PerformanceItem, PerformanceStatus } from '../types';
import { RoleGuard } from '../utils/helpers';
import {
  OFFLINE_SAVED_NOTICE,
  enqueueOfflineItem,
  generateClientRequestId,
  isLikelyOfflineError,
} from '../services/offlineQueue';
import { ConfirmDialog } from './ConfirmDialog';
import { SectionHeader } from './ui';

const LIVE_EVENT_STORAGE_KEY = 'kym_2027_admin_live_event_id';
const LIVE_TEAMS_CACHE_PREFIX = 'kym_2027_admin_live_teams_';

function readStoredLiveEventId(): string {
  try {
    return window.localStorage.getItem(LIVE_EVENT_STORAGE_KEY) || '';
  } catch {
    return '';
  }
}

function readCachedLiveTeams(eventId: string): PerformanceItem[] {
  if (!eventId) return [];
  try {
    const raw = window.sessionStorage.getItem(`${LIVE_TEAMS_CACHE_PREFIX}${eventId}`);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as PerformanceItem[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function AdminLiveStatusTab() {
  const { accessToken, staff, events, venues, contingents, isOnline, prefs, s, showToast, route } = useApp();

  const [selectedEventId, setSelectedEventId] = useState<string>(() => {
    const params = new URLSearchParams(route.search || '');
    const fromQuery = params.get('event')?.trim() || '';
    if (fromQuery) return fromQuery;
    const stored = readStoredLiveEventId();
    return stored || events[0]?.id || '';
  });
  const [teams, setTeams] = useState<PerformanceItem[]>(() => readCachedLiveTeams(selectedEventId));
  const [loading, setLoading] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [startingNext, setStartingNext] = useState(false);
  const [reordering, setReordering] = useState(false);

  // Add / edit form
  const [editingId, setEditingId] = useState<string | null>(null);
  const [contingentId, setContingentId] = useState('');
  const [universityName, setUniversityName] = useState('');
  const [notes, setNotes] = useState('');
  const [savingTeam, setSavingTeam] = useState(false);
  const [pendingDeleteTeam, setPendingDeleteTeam] = useState<PerformanceItem | null>(null);
  const [confirmBusy, setConfirmBusy] = useState(false);

  useEffect(() => {
    const params = new URLSearchParams(route.search || '');
    const fromQuery = params.get('event')?.trim() || '';
    if (fromQuery && events.some((ev) => ev.id === fromQuery)) {
      setSelectedEventId(fromQuery);
      return;
    }
    if (!selectedEventId && events.length > 0) {
      const stored = readStoredLiveEventId();
      setSelectedEventId(stored && events.some((ev) => ev.id === stored) ? stored : events[0].id);
    }
  }, [events, selectedEventId, route.search]);

  useEffect(() => {
    if (!selectedEventId) return;
    try {
      window.localStorage.setItem(LIVE_EVENT_STORAGE_KEY, selectedEventId);
    } catch {
      // ignore storage errors
    }
  }, [selectedEventId]);

  const handleErr = useCallback(
    (err: unknown) => {
      showToast(translateSupabaseError(err, prefs.lang, true), 'error');
    },
    [prefs.lang, showToast],
  );

  const loadTeams = useCallback(
    async (eventId: string) => {
      if (!eventId) {
        setTeams([]);
        return;
      }
      setLoading(true);
      try {
        const cached = readCachedLiveTeams(eventId);
        if (cached.length > 0) setTeams(cached);
        const rows = await fetchPerformancesByEvent(eventId);
        setTeams(rows);
        try {
          window.sessionStorage.setItem(`${LIVE_TEAMS_CACHE_PREFIX}${eventId}`, JSON.stringify(rows));
        } catch {
          // ignore storage errors
        }
      } catch (err) {
        handleErr(err);
      } finally {
        setLoading(false);
      }
    },
    [handleErr],
  );

  useEffect(() => {
    loadTeams(selectedEventId);
    setEditingId(null);
    setContingentId('');
    setUniversityName('');
    setNotes('');
  }, [selectedEventId, loadTeams]);

  if (!staff || !accessToken || !RoleGuard.canManageLiveStatus(staff.role, staff.disabled)) {
    return null;
  }

  const selectedEvent = events.find((ev) => ev.id === selectedEventId) || null;
  const hasUpcoming = teams.some((t) => t.status === 'upcoming');
  const venueMap = new Map(venues.map((v) => [v.id, v.name]));

  const statusLabel = (st: PerformanceStatus) => {
    if (st === 'live') return s.status_live;
    if (st === 'done') return s.status_done;
    return s.status_upcoming;
  };

  const resetForm = () => {
    setEditingId(null);
    setContingentId('');
    setUniversityName('');
    setNotes('');
  };

  const handleSaveTeam = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedEventId || !universityName.trim() || savingTeam) return;
    setSavingTeam(true);
    const clientRequestId = generateClientRequestId();
    const saveOffline = async () => {
      if (editingId) {
        await enqueueOfflineItem({
          kind: 'performance_update',
          label: `Update team: ${universityName.trim()}`,
          payload: {
            id: editingId,
            universityName: universityName.trim(),
            contingentId: contingentId || null,
            day: selectedEvent?.day || null,
            venueId: selectedEvent?.venueId || null,
            notes,
          },
        });
      } else {
        const nextPos = teams.reduce((max, t) => Math.max(max, t.position), 0) + 1;
        await enqueueOfflineItem({
          kind: 'performance_create',
          label: `Add team: ${universityName.trim()}`,
          clientRequestId,
          payload: {
            eventId: selectedEventId,
            universityName: universityName.trim(),
            contingentId: contingentId || null,
            position: nextPos,
            day: selectedEvent?.day || null,
            venueId: selectedEvent?.venueId || null,
            notes,
          },
        });
      }
      resetForm();
      showToast(OFFLINE_SAVED_NOTICE, 'warning');
    };

    if (!isOnline) {
      try {
        await saveOffline();
      } catch (err) {
        handleErr(err);
      } finally {
        setSavingTeam(false);
      }
      return;
    }

    try {
      if (editingId) {
        await adminUpdatePerformance(accessToken, editingId, {
          universityName,
          contingentId: contingentId || null,
          day: selectedEvent?.day || null,
          venueId: selectedEvent?.venueId || null,
          notes,
        });
      } else {
        const nextPos = teams.reduce((max, t) => Math.max(max, t.position), 0) + 1;
        await adminCreatePerformance(accessToken, {
          eventId: selectedEventId,
          universityName,
          contingentId: contingentId || null,
          position: nextPos,
          day: selectedEvent?.day || null,
          venueId: selectedEvent?.venueId || null,
          notes,
          clientRequestId,
        });
      }
      resetForm();
      showToast(s.live_team_saved, 'success');
      await loadTeams(selectedEventId);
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
      setSavingTeam(false);
    }
  };

  const handleSetStatus = async (id: string, status: PerformanceStatus) => {
    if (busyId) return;
    setBusyId(id);
    const saveOffline = async () => {
      await enqueueOfflineItem({
        kind: 'performance_status',
        label: `Set status: ${status}`,
        payload: { performanceId: id, status },
      });
      showToast(OFFLINE_SAVED_NOTICE, 'warning');
    };
    if (!isOnline) {
      try {
        await saveOffline();
      } catch (err) {
        handleErr(err);
      } finally {
        setBusyId(null);
      }
      return;
    }
    try {
      await adminSetTeamStatus(accessToken, id, status);
      showToast(s.live_status_updated, 'success');
      await loadTeams(selectedEventId);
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
      setBusyId(null);
    }
  };

  const handleStartNext = async () => {
    if (!selectedEventId || startingNext) return;
    setStartingNext(true);
    try {
      const nextId = await adminStartNextTeam(accessToken, selectedEventId);
      if (!nextId) {
        showToast(s.live_no_upcoming, 'info');
      } else {
        showToast(s.live_status_updated, 'success');
      }
      await loadTeams(selectedEventId);
    } catch (err) {
      handleErr(err);
    } finally {
      setStartingNext(false);
    }
  };

  const handleMove = async (index: number, direction: -1 | 1) => {
    const targetIdx = index + direction;
    if (reordering || targetIdx < 0 || targetIdx >= teams.length) return;
    const reordered = [...teams];
    const [moved] = reordered.splice(index, 1);
    reordered.splice(targetIdx, 0, moved);
    setReordering(true);
    setTeams(reordered.map((t, idx) => ({ ...t, position: idx + 1 })));
    try {
      await adminReorderPerformances(
        accessToken,
        selectedEventId,
        reordered.map((t) => t.id),
      );
      showToast(s.live_order_saved, 'success');
      await loadTeams(selectedEventId);
    } catch (err) {
      handleErr(err);
      await loadTeams(selectedEventId);
    } finally {
      setReordering(false);
    }
  };

  const handleDelete = async (id: string) => {
    if (busyId) return;
    setBusyId(id);
    try {
      await adminDeletePerformance(accessToken, id);
      if (editingId === id) resetForm();
      showToast(s.live_team_removed, 'success');
      await loadTeams(selectedEventId);
    } catch (err) {
      handleErr(err);
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="stack-md">
      <section className="fest-card fest-card-pad stack-sm">
        <div className="row-between-wrap">
          <SectionHeader
            title={s.live_status_tab}
            subtitle={selectedEvent?.venueId ? venueMap.get(selectedEvent.venueId) || s.live_venue_tba : undefined}
            count={String(teams.length)}
          />
          <div className="row-wrap">
            <button
              type="button"
              className="btn btn-primary btn-sm"
              disabled={!selectedEventId || startingNext || !hasUpcoming}
              onClick={handleStartNext}
            >
              <FastForward size={14} aria-hidden="true" />
              {startingNext ? s.loading_data : s.live_start_next_btn}
            </button>
            <button
              type="button"
              className="btn btn-outline btn-sm"
              disabled={loading || !selectedEventId}
              onClick={() => loadTeams(selectedEventId)}
            >
              <RefreshCw size={14} aria-hidden="true" />
              {s.refresh_button}
            </button>
          </div>
        </div>

        <div className="field-group">
          <label htmlFor="live-event-select" className="field-label">
            {s.live_select_event}
          </label>
          <select
            id="live-event-select"
            className="input-field"
            value={selectedEventId}
            onChange={(e) => setSelectedEventId(e.target.value)}
          >
            {events.map((ev) => (
              <option key={ev.id} value={ev.id}>
                {ev.title}
              </option>
            ))}
          </select>
        </div>
      </section>

      <form className="fest-card fest-card-pad stack-sm" onSubmit={handleSaveTeam}>
        <SectionHeader title={editingId ? s.live_edit_team : s.live_add_team} />
        {contingents.length > 0 ? (
          <div className="field-group">
            <label htmlFor="live-contingent" className="field-label">
              {s.live_contingent_optional}
            </label>
            <select
              id="live-contingent"
              className="input-field"
              value={contingentId}
              onChange={(e) => {
                const nextId = e.target.value;
                setContingentId(nextId);
                if (nextId) {
                  const found = contingents.find((c) => c.id === nextId);
                  if (found) setUniversityName(found.universityName);
                }
              }}
            >
              <option value="">{s.not_selected}</option>
              {contingents.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.universityName}
                </option>
              ))}
            </select>
          </div>
        ) : null}

        <div className="row-wrap">
          <div className="field-group flex-1">
            <label htmlFor="live-team-name" className="field-label">
              {s.live_team_label}
            </label>
            <input
              id="live-team-name"
              type="text"
              className="input-field"
              maxLength={160}
              value={universityName}
              onChange={(e) => setUniversityName(e.target.value)}
              required
            />
          </div>
          <div className="field-group flex-1">
            <label htmlFor="live-team-notes" className="field-label">
              {s.live_notes_label}
            </label>
            <input
              id="live-team-notes"
              type="text"
              className="input-field"
              maxLength={240}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
            />
          </div>
        </div>

        <div className="row-wrap">
          <button type="submit" className="btn btn-primary btn-sm" disabled={savingTeam || !selectedEventId}>
            <Plus size={14} aria-hidden="true" />
            {savingTeam ? s.loading_data : editingId ? s.live_update_team : s.live_add_team}
          </button>
          {editingId ? (
            <button type="button" className="btn btn-outline btn-sm" onClick={resetForm}>
              {s.cancel_button}
            </button>
          ) : null}
        </div>
      </form>

      {loading ? (
        <p className="text-sm muted-text m-0">{s.loading_data}</p>
      ) : teams.length === 0 ? (
        <div className="fest-card fest-card-muted empty-state">
          <p className="m-0 muted-text">{s.live_no_teams_admin}</p>
        </div>
      ) : (
        <div className="perf-list">
          {teams.map((team, idx) => {
            const isBusy = busyId === team.id || reordering || startingNext;
            const rowCls =
              team.status === 'live'
                ? 'perf-row perf-row-live perf-row-admin'
                : team.status === 'done'
                  ? 'perf-row perf-row-done perf-row-admin'
                  : 'perf-row perf-row-admin';
            return (
              <div key={team.id} className={rowCls}>
                <div className="perf-row-main">
                  <span className="perf-pos">#{idx + 1}</span>
                  <div className="stack-xs flex-1 min-w-0">
                    <div className="font-bold">{team.universityName}</div>
                    {team.notes ? <div className="text-xs muted-text">{team.notes}</div> : null}
                  </div>
                  <span className={`perf-badge perf-badge-${team.status}`}>
                    {team.status === 'live' ? <span className="perf-live-dot" aria-hidden="true" /> : null}
                    {statusLabel(team.status)}
                  </span>
                </div>

                <div className="perf-admin-actions">
                  <button
                    type="button"
                    className="btn btn-outline btn-sm"
                    aria-label={s.live_move_up}
                    disabled={isBusy || idx === 0}
                    onClick={() => handleMove(idx, -1)}
                  >
                    <ArrowUp size={14} aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    className="btn btn-outline btn-sm"
                    aria-label={s.live_move_down}
                    disabled={isBusy || idx === teams.length - 1}
                    onClick={() => handleMove(idx, 1)}
                  >
                    <ArrowDown size={14} aria-hidden="true" />
                  </button>
                  {team.status !== 'live' ? (
                    <button
                      type="button"
                      className="btn btn-primary btn-sm"
                      disabled={isBusy}
                      onClick={() => handleSetStatus(team.id, 'live')}
                    >
                      <Play size={14} aria-hidden="true" />
                      {s.live_start_btn}
                    </button>
                  ) : null}
                  {team.status !== 'done' ? (
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      disabled={isBusy}
                      onClick={() => handleSetStatus(team.id, 'done')}
                    >
                      <CheckCircle2 size={14} aria-hidden="true" />
                      {s.live_done_btn}
                    </button>
                  ) : null}
                  {team.status !== 'upcoming' ? (
                    <button
                      type="button"
                      className="btn btn-outline btn-sm"
                      disabled={isBusy}
                      onClick={() => handleSetStatus(team.id, 'upcoming')}
                    >
                      <RotateCcw size={14} aria-hidden="true" />
                      {s.live_reset_upcoming_btn}
                    </button>
                  ) : null}
                  <button
                    type="button"
                    className="btn btn-outline btn-sm"
                    disabled={isBusy}
                    onClick={() => {
                      setEditingId(team.id);
                      setContingentId(team.contingentId || '');
                      setUniversityName(team.universityName);
                      setNotes(team.notes || '');
                    }}
                  >
                    {s.live_edit_team}
                  </button>
                  <button
                    type="button"
                    className="btn btn-danger btn-sm"
                    aria-label={s.live_remove_btn}
                    disabled={isBusy}
                    onClick={() => setPendingDeleteTeam(team)}
                  >
                    <Trash2 size={14} aria-hidden="true" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      <ConfirmDialog
        open={Boolean(pendingDeleteTeam)}
        message={
          pendingDeleteTeam
            ? `Delete team "${pendingDeleteTeam.universityName}"? This cannot be undone.`
            : ''
        }
        confirmLabel="Delete"
        busy={confirmBusy}
        onConfirm={async () => {
          if (!pendingDeleteTeam || confirmBusy) return;
          setConfirmBusy(true);
          try {
            await handleDelete(pendingDeleteTeam.id);
            setPendingDeleteTeam(null);
          } finally {
            setConfirmBusy(false);
          }
        }}
        onCancel={() => {
          if (!confirmBusy) setPendingDeleteTeam(null);
        }}
      />
    </div>
  );
}
