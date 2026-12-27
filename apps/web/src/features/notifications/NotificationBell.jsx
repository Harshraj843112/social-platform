import { useEffect, useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { Bell } from 'lucide-react';
import { Button, Spinner } from '@social-platform/ui';
import { ensureSocket } from '../../lib/socket.js';
import { useT } from '../../lib/i18n.js';
import { useAuth } from '../../stores/auth.js';
import {
  notificationKeys,
  useNotifications,
  useMarkAllNotificationsRead,
} from './useNotifications.js';

// A fixed bell shown on every signed-in screen (mounted in RequireAuth). It shows
// the unread count and, when opened, a short list of notifications. A live
// notification:new over the shared socket just refreshes the query.
function timeAgo(iso) {
  const diff = Date.now() - new Date(iso).getTime();
  const mins = Math.floor(diff / 60000);
  if (mins < 1) return 'just now';
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  return `${Math.floor(hrs / 24)}d ago`;
}

export default function NotificationBell() {
  const t = useT();
  const accessToken = useAuth((s) => s.accessToken);
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(false);
  const panelRef = useRef(null);
  const { data, isLoading, isError, fetchNextPage, hasNextPage, isFetchingNextPage } =
    useNotifications();
  const markAll = useMarkAllNotificationsRead();

  // Refresh on a live push.
  useEffect(() => {
    const socket = ensureSocket();
    if (!socket) return undefined;
    const onNew = () => queryClient.invalidateQueries({ queryKey: notificationKeys.all() });
    socket.on('notification:new', onNew);
    return () => socket.off('notification:new', onNew);
  }, [accessToken, queryClient]);

  // Close on outside click / Escape.
  useEffect(() => {
    if (!open) return undefined;
    function onDown(e) {
      if (panelRef.current && !panelRef.current.contains(e.target)) setOpen(false);
    }
    function onKey(e) {
      if (e.key === 'Escape') setOpen(false);
    }
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  const items = data?.pages.flatMap((p) => p.notifications) ?? [];
  const unread = data?.pages[0]?.unreadCount ?? 0;

  return (
    <div ref={panelRef} className="fixed right-4 top-4 z-40">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-label={`Notifications${unread ? `, ${unread} unread` : ''}`}
        aria-expanded={open}
        className="relative grid h-11 w-11 place-items-center rounded-full border border-border bg-surface text-ink shadow-card transition-colors hover:bg-surface2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
      >
        <Bell className="h-5 w-5" aria-hidden="true" />
        {unread > 0 && (
          <span className="absolute -right-0.5 -top-0.5 grid min-w-5 place-items-center rounded-full bg-error px-1 text-xs font-semibold text-white">
            {unread > 99 ? '99+' : unread}
          </span>
        )}
      </button>

      {open && (
        <div
          role="dialog"
          aria-label={t('notif.title')}
          className="absolute right-0 mt-2 w-80 max-w-[calc(100vw-2rem)] overflow-hidden rounded-2xl border border-border bg-surface shadow-float"
        >
          <div className="flex items-center justify-between border-b border-border px-4 py-2.5">
            <span className="font-semibold text-ink">{t('notif.title')}</span>
            {unread > 0 && (
              <button
                type="button"
                onClick={() => markAll.mutate()}
                className="text-xs font-medium text-primary hover:underline disabled:opacity-50"
                disabled={markAll.isPending}
              >
                {t('notif.markAll')}
              </button>
            )}
          </div>

          <div className="max-h-96 overflow-y-auto">
            {isLoading ? (
              <div className="grid place-items-center py-8">
                <Spinner label={t('common.loading')} />
              </div>
            ) : isError ? (
              <p role="alert" className="px-4 py-6 text-center text-sm text-error">
                {t('notif.loadError')}
              </p>
            ) : items.length === 0 ? (
              <p className="px-4 py-8 text-center text-sm text-ink opacity-60">
                {t('notif.empty')}
              </p>
            ) : (
              <ul>
                {items.map((n) => (
                  <li
                    key={n.id}
                    className={`border-b border-border px-4 py-3 ${n.readAt ? '' : 'bg-primary/5'}`}
                  >
                    <div className="flex items-start gap-2">
                      {!n.readAt && (
                        <span className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-primary" aria-hidden="true" />
                      )}
                      <div className="min-w-0">
                        <div className="text-sm font-medium text-ink">{n.title}</div>
                        {n.body && <div className="text-sm text-ink opacity-70">{n.body}</div>}
                        <div className="mt-0.5 text-xs text-ink opacity-50">{timeAgo(n.createdAt)}</div>
                      </div>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>

          {hasNextPage && (
            <div className="border-t border-border p-2">
              <Button
                variant="outline"
                size="sm"
                className="w-full"
                onClick={() => fetchNextPage()}
                loading={isFetchingNextPage}
              >
                {t('common.loadMore')}
              </Button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
