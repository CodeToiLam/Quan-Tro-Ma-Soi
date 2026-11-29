import React, { useState } from 'react';
import { Copy, Volume2 } from 'lucide-react';
import type { LogEntry, NotificationRecord } from '../engine/types';

interface LogViewProps {
  logs: LogEntry[];
  notifications: NotificationRecord[];
  onSpeakLatest: () => void;
  onCopySummary: () => void;
}

export const LogView: React.FC<LogViewProps> = ({
  logs,
  notifications,
  onSpeakLatest,
  onCopySummary,
}) => {
  const [subTab, setSubTab] = useState<'game' | 'notifications'>('game');

  return (
    <div className="space-y-5 pb-20 md:pb-8 max-w-4xl">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl md:text-3xl font-bold text-ink">Nhật ký & Thông báo</h1>
          <p className="text-sm text-ink-muted mt-1">
            Toàn bộ diễn biến các đêm, phán quyết treo cổ và lịch sử phát thông báo.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={logs.length === 0}
            onClick={onSpeakLatest}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-hairline bg-surface text-xs font-semibold text-ink disabled:opacity-40"
          >
            <Volume2 className="w-3.5 h-3.5 text-accent" />
            <span>Đọc gần nhất</span>
          </button>
          <button
            type="button"
            disabled={logs.length === 0}
            onClick={onCopySummary}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-hairline bg-surface text-xs font-semibold text-ink disabled:opacity-40"
          >
            <Copy className="w-3.5 h-3.5" />
            <span>Sao chép nhật ký</span>
          </button>
        </div>
      </div>

      <div className="inline-grid grid-cols-2 gap-1 p-1 rounded-xl bg-surface-muted">
        <button
          type="button"
          onClick={() => setSubTab('game')}
          className={`px-4 py-2 rounded-lg text-xs font-semibold transition-colors ${
            subTab === 'game' ? 'bg-surface text-ink shadow-sm' : 'text-ink-muted hover:text-ink'
          }`}
        >
          Diễn biến ván đấu ({logs.length})
        </button>
        <button
          type="button"
          onClick={() => setSubTab('notifications')}
          className={`px-4 py-2 rounded-lg text-xs font-semibold transition-colors ${
            subTab === 'notifications' ? 'bg-surface text-ink shadow-sm' : 'text-ink-muted hover:text-ink'
          }`}
        >
          Lịch sử thông báo ({notifications.length})
        </button>
      </div>

      {subTab === 'game' ? (
        logs.length === 0 ? (
          <div className="rounded-2xl bg-surface border border-hairline p-8 text-center text-sm text-ink-muted">
            Chưa có diễn biến nào được ghi nhận.
          </div>
        ) : (
          <div className="space-y-2.5">
            {logs.map((entry) => (
              <div key={entry.id} className="rounded-2xl bg-surface border border-hairline p-4 space-y-1.5">
                <div className="flex items-center justify-between gap-2 text-xs text-ink-muted">
                  <span className="font-bold text-ink">{entry.title}</span>
                  <span className="font-tabular">
                    {new Date(entry.timestamp).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })}
                  </span>
                </div>
                <p className="text-sm text-ink-muted leading-relaxed">{entry.detail}</p>
              </div>
            ))}
          </div>
        )
      ) : notifications.length === 0 ? (
        <div className="rounded-2xl bg-surface border border-hairline p-8 text-center text-sm text-ink-muted">
          Chưa có thông báo nào được phát trong phiên này.
        </div>
      ) : (
        <div className="space-y-2.5">
          {notifications.map((n) => (
            <div key={n.id} className="rounded-2xl bg-surface border border-hairline p-4 space-y-1">
              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="font-bold text-ink">{n.title}</span>
                <span className="font-tabular text-ink-muted">
                  {new Date(n.timestamp).toLocaleTimeString('vi-VN', {
                    hour: '2-digit',
                    minute: '2-digit',
                    second: '2-digit',
                  })}
                </span>
              </div>
              {n.message && <p className="text-sm text-ink-muted">{n.message}</p>}
              <div className="text-[11px] text-ink-muted pt-1">
                Kênh: {n.source === 'broadcast' ? 'Phát tới bàn chơi' : n.source === 'system' ? 'Hệ thống' : 'Nội bộ'}
                {typeof n.deliveredCount === 'number' ? ` · Đã giao ${n.deliveredCount} máy` : ''}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
