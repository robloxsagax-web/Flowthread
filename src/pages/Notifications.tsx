import React from 'react';
import { useNavigate } from 'react-router-dom';
import { Bell, Check, Trash2, ArrowRight } from 'lucide-react';
import { useNotifications } from '../contexts/NotificationContext';
import { formatTimestamp } from '../lib/firebase';
import { AppShell } from '../components/AppShell';

export function Notifications() {
  const { notifications, markAsRead, deleteNotification } = useNotifications();
  const navigate = useNavigate();

  return (
    <AppShell title="Notifications">
      {notifications.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-2xl p-12 text-center">
          <Bell className="w-8 h-8 text-slate-400 mx-auto mb-3" />
          <h3 className="text-base font-semibold text-slate-900">All caught up</h3>
          <p className="text-sm text-slate-500 mt-1">
            Notifications for messages, milestones, payments, and deliveries will appear here in real time.
          </p>
        </div>
      ) : (
        <div className="bg-white border border-slate-200 rounded-2xl divide-y divide-slate-100">
          {notifications.map((n) => (
            <div
              key={n.id}
              className={`px-6 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4 ${
                !n.read ? 'bg-blue-50/40' : ''
              }`}
            >
              <div className="min-w-0">
                <div className="flex items-center gap-2 text-xs text-slate-500 mb-0.5">
                  <span className="capitalize font-medium text-slate-700">{n.type}</span>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono">{formatTimestamp(n.createdAt)}</span>
                  {!n.read && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span className="font-semibold text-blue-700">Unread</span>
                    </>
                  )}
                </div>
                <p className="text-sm font-semibold text-slate-900">{n.title}</p>
                <p className="text-xs text-slate-600 mt-0.5">{n.body}</p>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                {n.threadId && (
                  <button
                    type="button"
                    onClick={async () => {
                      if (!n.read) await markAsRead(n.id);
                      navigate(`/threads/${n.threadId}`);
                    }}
                    className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold bg-slate-900 text-white rounded-xl hover:bg-slate-800 whitespace-nowrap"
                  >
                    Open Thread
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                )}
                {!n.read && (
                  <button
                    type="button"
                    onClick={() => markAsRead(n.id)}
                    className="p-2 text-slate-500 hover:text-blue-700 rounded-lg hover:bg-slate-100"
                    title="Mark as read"
                  >
                    <Check className="w-4 h-4" />
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => deleteNotification(n.id)}
                  className="p-2 text-slate-400 hover:text-red-600 rounded-lg hover:bg-red-50"
                  title="Delete notification"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </AppShell>
  );
}
