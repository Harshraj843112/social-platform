import { useState } from 'react';
import { Link, Navigate } from 'react-router-dom';
import { useAuth } from '../../stores/auth.js';
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  EmptyState,
  Spinner,
} from '@social-platform/ui';
import { showMoney } from '../wallet/queries.js';
import { useT } from '../../lib/i18n.js';
import {
  useOverview,
  useAnalytics,
  useSettings,
  useUpdateSetting,
  useReports,
  useReportStats,
  useResolveReport,
  useUsers,
  useSetUserStatus,
  useAdminWithdrawals,
  useDecideWithdrawal,
  useHostApplications,
  useDecideHostApplication,
} from './useAdmin.js';

// Admin console. The page is only reachable by an ADMIN (guarded route + a link
// shown only to admins), and every endpoint it calls is independently gated on
// the server — this screen just mirrors that authority.

const TABS = [
  ['overview', 'admin.tab.overview'],
  ['analytics', 'admin.tab.analytics'],
  ['settings', 'admin.tab.settings'],
  ['moderation', 'admin.tab.moderation'],
  ['hosts', 'admin.tab.hosts'],
  ['users', 'admin.tab.users'],
  ['withdrawals', 'admin.tab.withdrawals'],
];

const field =
  'rounded-lg border border-gray-300 bg-surface px-3 py-2 text-sm text-ink outline-none focus-visible:ring-2 focus-visible:ring-primary';

export default function AdminPage() {
  const t = useT();
  const role = useAuth((s) => s.user?.role);
  const [tab, setTab] = useState('overview');
  // The server enforces admin on every endpoint; this just keeps non-admins off
  // the screen entirely rather than showing them a wall of 403s.
  if (role && role !== 'ADMIN') return <Navigate to="/app" replace />;
  return (
    <main className="min-h-screen bg-background px-4 py-8">
      <div className="mx-auto w-full max-w-4xl space-y-6">
        <header className="flex items-center justify-between">
          <h1 className="text-2xl font-semibold text-ink">{t('nav.admin')}</h1>
          <Link to="/app" className="text-sm text-primary hover:underline">
            {t('common.back')}
          </Link>
        </header>

        <nav className="flex flex-wrap gap-2" aria-label="Admin sections">
          {TABS.map(([key, label]) => (
            <Button
              key={key}
              size="sm"
              variant={tab === key ? 'primary' : 'outline'}
              onClick={() => setTab(key)}
            >
              {t(label)}
            </Button>
          ))}
        </nav>

        {tab === 'overview' && <OverviewPanel />}
        {tab === 'analytics' && <AnalyticsPanel />}
        {tab === 'settings' && <SettingsPanel />}
        {tab === 'moderation' && <ModerationPanel />}
        {tab === 'hosts' && <HostApplicationsPanel />}
        {tab === 'users' && <UsersPanel />}
        {tab === 'withdrawals' && <WithdrawalsPanel />}
      </div>
    </main>
  );
}

function Loading() {
  const t = useT();
  return (
    <div className="grid place-items-center py-16">
      <Spinner label={t('common.loading')} />
    </div>
  );
}

function LoadError({ error }) {
  const t = useT();
  return (
    <p role="alert" className="rounded-lg bg-error/10 px-3 py-2 text-sm text-error">
      {error?.message || t('admin.loadError')}
    </p>
  );
}

function Tile({ label, value }) {
  return (
    <Card>
      <CardContent className="p-4">
        <div className="text-xs uppercase tracking-wide text-ink opacity-60">{label}</div>
        <div className="mt-1 text-2xl font-bold text-ink">{value}</div>
      </CardContent>
    </Card>
  );
}

function OverviewPanel() {
  const t = useT();
  const { data, isLoading, isError, error } = useOverview();
  if (isLoading) return <Loading />;
  if (isError) return <LoadError error={error} />;
  const { users, calls, messages, reports } = data;
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Tile label={t('admin.ov.users')} value={users.total} />
        <Tile label={t('admin.ov.calls')} value={calls.total} />
        <Tile label={t('admin.ov.settledCalls')} value={calls.settled} />
        <Tile label={t('admin.ov.openReports')} value={reports.open} />
        <Tile label={t('admin.ov.grossRevenue')} value={showMoney(calls.grossRevenueMinor)} />
        <Tile label={t('admin.ov.commission')} value={showMoney(calls.platformCommissionMinor)} />
        <Tile label={t('admin.ov.messages')} value={messages.total} />
      </div>
      <Card>
        <CardHeader>
          <CardTitle>{t('admin.ov.byRoleStatus')}</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-wrap gap-2">
          {Object.entries(users.byRole).map(([k, v]) => (
            <Badge key={k} tone="neutral">{`${k}: ${v}`}</Badge>
          ))}
          {Object.entries(users.byStatus).map(([k, v]) => (
            <Badge key={k} tone="primary">{`${k}: ${v}`}</Badge>
          ))}
        </CardContent>
      </Card>
    </div>
  );
}

function shortDay(iso) {
  const d = new Date(iso);
  return `${d.getDate()}/${d.getMonth() + 1}`;
}

// A dependency-free mini bar chart: each bar's height is a % of the window max.
function Bars({ title, data, valueKey, format }) {
  const t = useT();
  const max = Math.max(1, ...data.map((d) => d[valueKey]));
  return (
    <Card>
      <CardHeader>
        <CardTitle>{title}</CardTitle>
      </CardHeader>
      <CardContent>
        {data.length === 0 ? (
          <p className="text-sm text-ink opacity-60">{t('admin.an.noData')}</p>
        ) : (
          <div className="flex h-28 items-end gap-1 overflow-x-auto">
            {data.map((d) => (
              <div
                key={d.day}
                className="flex min-w-2 flex-1 flex-col justify-end"
                title={`${shortDay(d.day)}: ${format ? format(d[valueKey]) : d[valueKey]}`}
              >
                <div
                  className="w-full rounded-t bg-primary"
                  style={{ height: `${Math.round((d[valueKey] / max) * 100)}%` }}
                />
              </div>
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  );
}

function AnalyticsPanel() {
  const t = useT();
  const [days, setDays] = useState(30);
  const { data, isLoading, isError, error } = useAnalytics(days);

  return (
    <div className="space-y-4">
      <div className="flex gap-2">
        {[7, 30, 90].map((d) => (
          <Button
            key={d}
            size="sm"
            variant={days === d ? 'primary' : 'outline'}
            onClick={() => setDays(d)}
          >
            {d}d
          </Button>
        ))}
      </div>

      {isLoading ? (
        <Loading />
      ) : isError ? (
        <LoadError error={error} />
      ) : (
        <>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <Tile label={t('admin.an.callsWindow')} value={data.callStats.total} />
            <Tile label={t('admin.an.settled')} value={data.callStats.settled} />
            <Tile label={t('admin.an.avgSecs')} value={data.callStats.avgBilledSeconds} />
            <Tile label={t('admin.an.giftsSent')} value={data.giftStats.count} />
            <Tile label={t('admin.an.giftRevenue')} value={showMoney(data.giftStats.grossMinor)} />
          </div>
          <Bars title={t('admin.an.signups')} data={data.signupsByDay} valueKey="count" />
          <Bars
            title={t('admin.an.revenue')}
            data={data.revenueByDay}
            valueKey="grossMinor"
            format={showMoney}
          />
          <Card>
            <CardHeader>
              <CardTitle>{t('admin.an.topEarners')}</CardTitle>
            </CardHeader>
            <CardContent>
              {data.topHosts.length === 0 ? (
                <p className="text-sm text-ink opacity-60">{t('admin.an.noEarnings')}</p>
              ) : (
                <ul className="space-y-2">
                  {data.topHosts.map((h, i) => (
                    <li key={h.userId} className="flex items-center justify-between text-sm">
                      <span className="text-ink">
                        {i + 1}. {h.displayName}
                      </span>
                      <span className="font-medium text-ink">{showMoney(h.earnedMinor)}</span>
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>
        </>
      )}
    </div>
  );
}

function SettingsPanel() {
  const { data, isLoading, isError, error } = useSettings();
  if (isLoading) return <Loading />;
  if (isError) return <LoadError error={error} />;
  return (
    <div className="space-y-2">
      {data.settings.map((s) => (
        <SettingRow key={s.key} setting={s} />
      ))}
    </div>
  );
}

function SettingRow({ setting }) {
  const t = useT();
  const [value, setValue] = useState(String(setting.value));
  const update = useUpdateSetting();
  const dirty = String(setting.value) !== value;

  function onSave() {
    const next = Number(value);
    if (!Number.isInteger(next) || next < 0) return;
    update.mutate({ key: setting.key, value: next });
  }

  return (
    <Card>
      <CardContent className="flex flex-wrap items-center justify-between gap-3 p-4">
        <div className="min-w-0">
          <div className="truncate font-medium text-ink">{setting.key}</div>
          <div className="text-xs text-ink opacity-60">{setting.category}</div>
        </div>
        <div className="flex items-center gap-2">
          <label className="sr-only" htmlFor={`set-${setting.key}`}>
            {setting.key}
          </label>
          <input
            id={`set-${setting.key}`}
            type="number"
            min="0"
            step="1"
            value={value}
            onChange={(e) => setValue(e.target.value)}
            className={`${field} w-32`}
          />
          <Button size="sm" onClick={onSave} loading={update.isPending} disabled={!dirty}>
            {t('common.save')}
          </Button>
        </div>
        {update.isError && (
          <p role="alert" className="w-full text-sm text-error">
            {update.error?.message || t('admin.set.saveError')}
          </p>
        )}
      </CardContent>
    </Card>
  );
}

function LoadMore({ query }) {
  const t = useT();
  if (!query.hasNextPage) return null;
  return (
    <Button
      variant="outline"
      className="w-full"
      onClick={() => query.fetchNextPage()}
      loading={query.isFetchingNextPage}
    >
      {t('common.loadMore')}
    </Button>
  );
}

function reportDate(iso) {
  const d = new Date(iso);
  return d.toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
}

function ModerationPanel() {
  const t = useT();
  const [status, setStatus] = useState('OPEN');
  const [reason, setReason] = useState(null); // null = all reasons
  const stats = useReportStats();
  const query = useReports(status, reason ?? undefined);
  const resolve = useResolveReport();
  const reports = query.data?.pages.flatMap((p) => p.reports) ?? [];
  // Which row is being acted on, so only its buttons spin (not every open card).
  const pendingId = resolve.isPending ? resolve.variables?.id : null;

  return (
    <div className="space-y-4">
      {/* Queue breakdown, computed in the DB. */}
      {stats.isSuccess && (
        <Card>
          <CardContent className="space-y-3 p-4">
            <div className="flex flex-wrap gap-2">
              {['OPEN', 'RESOLVED', 'DISMISSED'].map((s) => (
                <Badge key={s} tone={s === 'OPEN' ? 'warning' : 'neutral'}>
                  {s}: {stats.data.statusCounts?.[s] ?? 0}
                </Badge>
              ))}
            </div>
            {stats.data.topReasons?.length > 0 && (
              <div className="space-y-1">
                <p className="text-xs font-medium uppercase tracking-wide text-ink opacity-60">
                  {t('admin.mod.topReasons')}
                </p>
                <div className="flex flex-wrap gap-2">
                  {stats.data.topReasons.map((t) => (
                    <button
                      key={t.reason}
                      type="button"
                      onClick={() => {
                        setStatus('OPEN');
                        setReason(reason === t.reason ? null : t.reason);
                      }}
                      className={`rounded-full border px-2.5 py-1 text-xs transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary ${
                        reason === t.reason
                          ? 'border-primary bg-primary text-white'
                          : 'border-primary/30 text-ink hover:bg-primary/5'
                      }`}
                      aria-pressed={reason === t.reason}
                    >
                      {t.reason} · {t.count}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </CardContent>
        </Card>
      )}

      <div className="flex flex-wrap items-center gap-2">
        {['OPEN', 'RESOLVED', 'DISMISSED'].map((s) => (
          <Button key={s} size="sm" variant={status === s ? 'primary' : 'outline'} onClick={() => setStatus(s)}>
            {s}
          </Button>
        ))}
        {reason && (
          <Button size="sm" variant="ghost" onClick={() => setReason(null)}>
            {t('admin.mod.reason')}: {reason} ✕
          </Button>
        )}
      </div>

      {query.isLoading ? (
        <Loading />
      ) : query.isError ? (
        <LoadError error={query.error} />
      ) : reports.length === 0 ? (
        <EmptyState title={t('admin.mod.emptyTitle')} description={t('admin.mod.emptyMsg')} />
      ) : (
        reports.map((r) => {
          const busy = pendingId === r.id;
          return (
            <Card key={r.id}>
              <CardContent className="space-y-2 p-4">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-medium text-ink">{r.reason}</span>
                  <Badge tone={r.status === 'OPEN' ? 'warning' : 'neutral'}>{r.status}</Badge>
                </div>
                <p className="text-sm text-ink opacity-80">
                  {r.reported.displayName} reported by {r.reporter.displayName}
                </p>
                {r.detail && <p className="text-sm text-ink opacity-70">“{r.detail}”</p>}
                <p className="text-xs text-ink opacity-50">{reportDate(r.createdAt)}</p>
                {r.status === 'OPEN' && (
                  <div className="flex flex-wrap gap-2 pt-1">
                    <Button
                      size="sm"
                      onClick={() => resolve.mutate({ id: r.id, status: 'RESOLVED', suspendReported: true })}
                      loading={busy}
                      disabled={resolve.isPending && !busy}
                    >
                      {t('admin.mod.resolveSuspend')}
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => resolve.mutate({ id: r.id, status: 'RESOLVED' })}
                      loading={busy}
                      disabled={resolve.isPending && !busy}
                    >
                      {t('admin.mod.resolve')}
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => resolve.mutate({ id: r.id, status: 'DISMISSED' })}
                      loading={busy}
                      disabled={resolve.isPending && !busy}
                    >
                      {t('admin.mod.dismiss')}
                    </Button>
                  </div>
                )}
              </CardContent>
            </Card>
          );
        })
      )}
      <LoadMore query={query} />
    </div>
  );
}

function HostApplicationsPanel() {
  const t = useT();
  const query = useHostApplications();
  const decide = useDecideHostApplication();
  const applications = query.data?.pages.flatMap((p) => p.applications) ?? [];
  const pendingId = decide.isPending ? decide.variables?.userId : null;

  if (query.isLoading) return <Loading />;
  if (query.isError) return <LoadError error={query.error} />;
  if (applications.length === 0) {
    return <EmptyState title={t('admin.hosts.emptyTitle')} description={t('admin.hosts.emptyMsg')} />;
  }

  return (
    <div className="space-y-3">
      {applications.map((a) => {
        const busy = pendingId === a.userId;
        return (
          <Card key={a.userId}>
            <CardContent className="flex flex-wrap items-center justify-between gap-2 p-4">
              <div className="min-w-0">
                <div className="truncate font-medium text-ink">{a.displayName}</div>
                <div className="truncate text-xs text-ink opacity-60">
                  {[a.city, a.languages.join(', ')].filter(Boolean).join(' · ') || '—'}
                </div>
                {a.requestedAt && (
                  <div className="text-xs text-ink opacity-50">{reportDate(a.requestedAt)}</div>
                )}
              </div>
              <div className="flex gap-2">
                <Button
                  size="sm"
                  onClick={() => decide.mutate({ userId: a.userId, decision: 'VERIFIED' })}
                  loading={busy}
                  disabled={decide.isPending && !busy}
                >
                  {t('admin.hosts.approve')}
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => decide.mutate({ userId: a.userId, decision: 'REJECTED' })}
                  loading={busy}
                  disabled={decide.isPending && !busy}
                >
                  {t('admin.hosts.reject')}
                </Button>
              </div>
            </CardContent>
          </Card>
        );
      })}
      <LoadMore query={query} />
    </div>
  );
}

function UsersPanel() {
  const t = useT();
  const [queryText, setQueryText] = useState('');
  const [applied, setApplied] = useState({});
  const query = useUsers(applied);
  const setStatus = useSetUserStatus();
  const users = query.data?.pages.flatMap((p) => p.users) ?? [];

  return (
    <div className="space-y-3">
      <form
        className="flex flex-wrap gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          setApplied({ query: queryText.trim() || undefined });
        }}
      >
        <input
          className={`${field} flex-1`}
          placeholder={t('admin.users.searchPh')}
          value={queryText}
          onChange={(e) => setQueryText(e.target.value)}
          aria-label={t('admin.users.searchAria')}
        />
        <Button type="submit" size="sm">
          {t('common.search')}
        </Button>
      </form>
      {query.isLoading ? (
        <Loading />
      ) : query.isError ? (
        <LoadError error={query.error} />
      ) : users.length === 0 ? (
        <EmptyState title={t('admin.users.emptyTitle')} description={t('admin.users.emptyMsg')} />
      ) : (
        users.map((u) => (
          <Card key={u.id}>
            <CardContent className="flex flex-wrap items-center justify-between gap-2 p-4">
              <div className="min-w-0">
                <div className="truncate font-medium text-ink">
                  {u.displayName}{' '}
                  <Badge tone={u.status === 'ACTIVE' ? 'success' : 'error'}>{u.status}</Badge>
                </div>
                <div className="truncate text-xs text-ink opacity-60">
                  {u.email} · {u.role} · {u.verificationStatus}
                </div>
              </div>
              {u.status === 'ACTIVE' ? (
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => setStatus.mutate({ id: u.id, status: 'SUSPENDED' })}
                  loading={setStatus.isPending}
                >
                  Suspend
                </Button>
              ) : u.status === 'SUSPENDED' ? (
                <Button
                  size="sm"
                  onClick={() => setStatus.mutate({ id: u.id, status: 'ACTIVE' })}
                  loading={setStatus.isPending}
                >
                  Reactivate
                </Button>
              ) : null}
            </CardContent>
          </Card>
        ))
      )}
      <LoadMore query={query} />
    </div>
  );
}

const WITHDRAWAL_TONE = { PENDING: 'warning', PAID: 'success', REJECTED: 'error' };

function WithdrawalsPanel() {
  const [status, setStatus] = useState('PENDING');
  const query = useAdminWithdrawals(status);
  const decide = useDecideWithdrawal();
  const withdrawals = query.data?.pages.flatMap((p) => p.withdrawals) ?? [];

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-2">
        {['PENDING', 'PAID', 'REJECTED'].map((s) => (
          <Button key={s} size="sm" variant={status === s ? 'primary' : 'outline'} onClick={() => setStatus(s)}>
            {s}
          </Button>
        ))}
      </div>
      {query.isLoading ? (
        <Loading />
      ) : query.isError ? (
        <LoadError error={query.error} />
      ) : withdrawals.length === 0 ? (
        <EmptyState title="No withdrawals" description="Nothing in this state." />
      ) : (
        withdrawals.map((w) => (
          <Card key={w.id}>
            <CardContent className="flex flex-wrap items-center justify-between gap-2 p-4">
              <div className="min-w-0">
                <div className="font-medium text-ink">
                  {showMoney(w.amountMinor)}{' '}
                  <Badge tone={WITHDRAWAL_TONE[w.status] ?? 'neutral'}>{w.status}</Badge>
                </div>
                <div className="truncate text-xs text-ink opacity-60">
                  {w.host?.displayName ?? w.hostId}
                  {w.note ? ` · “${w.note}”` : ''}
                </div>
              </div>
              {w.status === 'PENDING' && (
                <div className="flex gap-2">
                  <Button
                    size="sm"
                    onClick={() => decide.mutate({ id: w.id, approve: true })}
                    loading={decide.isPending}
                  >
                    Approve
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => decide.mutate({ id: w.id, approve: false })}
                    loading={decide.isPending}
                  >
                    Reject
                  </Button>
                </div>
              )}
            </CardContent>
          </Card>
        ))
      )}
      <LoadMore query={query} />
    </div>
  );
}
