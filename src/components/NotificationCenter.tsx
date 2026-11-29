import React, { useEffect, useState } from 'react';
import { Bell, Check, Send, Volume2, VolumeX, X } from 'lucide-react';
import type { NotificationRecord, NotificationSeverity } from '../engine/types';

interface ToastStackProps {
  toasts: NotificationRecord[];
  onDismiss: (id: string) => void;
}

const SEVERITY_STYLES: Record<NotificationSeverity, string> = {
  info: 'border-hairline bg-surface text-ink',
  success: 'border-emerald-500/40 bg-surface text-ink',
  warning: 'border-amber-500/45 bg-surface text-ink',
  danger: 'border-red-500/45 bg-surface text-ink',
};

const SEVERITY_LABEL: Record<NotificationSeverity, string> = {
  info: 'Thông tin',
  success: 'Hoàn tất',
  warning: 'Lưu ý',
  danger: 'Cảnh báo',
};

export const ToastStack: React.FC<ToastStackProps> = ({ toasts, onDismiss }) => {
  if (!toasts.length) return null;
  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed right-3 left-3 sm:left-auto sm:right-5 bottom-16 md:bottom-5 z-50 flex flex-col gap-2 sm:w-96 pointer-events-none"
    >
      {toasts.map((t) => (
        <div
          key={t.id}
          className={`pointer-events-auto rounded-2xl border p-3.5 shadow-xl flex items-start justify-between gap-3 ${SEVERITY_STYLES[t.severity]}`}
        >
          <div className="min-w-0">
            <div className="flex items-center gap-2 text-xs text-ink-muted">
              <span className="font-semibold text-ink">{t.title}</span>
              <span aria-hidden="true">·</span>
              <span>{SEVERITY_LABEL[t.severity]}</span>
              {typeof t.deliveredCount === 'number' && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="text-safe font-medium">Đã gửi {t.deliveredCount} máy</span>
                </>
              )}
            </div>
            {t.message && <p className="text-xs text-ink-muted mt-1 leading-relaxed">{t.message}</p>}
          </div>
          <button
            type="button"
            onClick={() => onDismiss(t.id)}
            aria-label="Đóng thông báo"
            className="shrink-0 p-1 rounded-lg text-ink-muted hover:text-ink hover:bg-surface-muted transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      ))}
    </div>
  );
};

interface NotificationCenterModalProps {
  open: boolean;
  onClose: () => void;
  history: NotificationRecord[];
  onClearHistory: () => void;
  soundEnabled: boolean;
  onToggleSound: () => void;
  browserPermission: NotificationPermission | 'unsupported';
  onRequestBrowserPermission: () => void;
  roomCode: string | null;
  onlineCount: number;
  onSendNotification: (payload: {
    title: string;
    message: string;
    severity: NotificationSeverity;
    broadcast: boolean;
    speak: boolean;
  }) => void;
  onRunSelfTest: () => void;
}

const QUICK_PRESETS = [
  { title: 'Vào ban đêm', message: 'Cả làng nhắm mắt giữ im lặng, chuẩn bị gọi vai.', severity: 'info' as const },
  { title: 'Còn 30 giây thảo luận', message: 'Sắp hết thời gian tranh luận, hãy chốt nghi phạm.', severity: 'warning' as const },
  { title: 'Mở phiên biểu quyết', message: 'Mời tất cả người chơi còn sống tiến hành bỏ phiếu.', severity: 'danger' as const },
];

export const NotificationCenterModal: React.FC<NotificationCenterModalProps> = ({
  open,
  onClose,
  history,
  onClearHistory,
  soundEnabled,
  onToggleSound,
  browserPermission,
  onRequestBrowserPermission,
  roomCode,
  onlineCount,
  onSendNotification,
  onRunSelfTest,
}) => {
  const [title, setTitle] = useState('');
  const [message, setMessage] = useState('');
  const [severity, setSeverity] = useState<NotificationSeverity>('info');
  const [broadcast, setBroadcast] = useState(true);
  const [speak, setSpeak] = useState(false);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() && !message.trim()) return;
    onSendNotification({
      title: title.trim() || 'Thông báo từ Quản trò',
      message: message.trim(),
      severity,
      broadcast: Boolean(roomCode) && broadcast,
      speak,
    });
    setTitle('');
    setMessage('');
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Trung tâm thông báo"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="bg-surface border border-hairline w-full sm:max-w-xl rounded-t-3xl sm:rounded-2xl max-h-[90dvh] flex flex-col overflow-hidden shadow-2xl">
        <div className="px-5 py-4 border-b border-hairline flex items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-lg font-bold text-ink">Trung tâm thông báo</h2>
            <p className="text-xs text-ink-muted mt-0.5">
              {roomCode
                ? `Phòng #${roomCode} đang mở · ${onlineCount} máy kết nối`
                : 'Đang chạy Offline — thông báo hiển thị nội bộ, âm thanh & giọng đọc'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng trung tâm thông báo"
            className="min-w-[40px] min-h-[40px] rounded-xl flex items-center justify-center text-ink-muted hover:text-ink hover:bg-surface-muted"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 overflow-y-auto thin-scroll space-y-5">
          {/* Channels & Self-Test Bar */}
          <div className="grid sm:grid-cols-3 gap-2.5">
            <button
              type="button"
              onClick={onToggleSound}
              className="flex items-center justify-center gap-2 min-h-[44px] px-3 py-2 rounded-xl border border-hairline bg-surface-elevated text-xs font-semibold text-ink hover:border-amber-500/40 transition-colors"
            >
              {soundEnabled ? <Volume2 className="w-4 h-4 text-accent" /> : <VolumeX className="w-4 h-4 text-ink-muted" />}
              <span>{soundEnabled ? 'Âm thanh: Bật' : 'Âm thanh: Tắt'}</span>
            </button>

            <button
              type="button"
              onClick={onRequestBrowserPermission}
              className="flex items-center justify-center gap-2 min-h-[44px] px-3 py-2 rounded-xl border border-hairline bg-surface-elevated text-xs font-semibold text-ink hover:border-amber-500/40 transition-colors"
            >
              <Bell className="w-4 h-4 text-accent" />
              <span>
                {browserPermission === 'granted'
                  ? 'Đẩy hệ thống: Bật'
                  : browserPermission === 'unsupported'
                    ? 'Không hỗ trợ đẩy'
                    : 'Bật thông báo đẩy'}
              </span>
            </button>

            <button
              type="button"
              onClick={onRunSelfTest}
              className="flex items-center justify-center gap-2 min-h-[44px] px-3 py-2 rounded-xl bg-accent-soft text-accent text-xs font-semibold hover:opacity-90 transition-opacity"
            >
              <Check className="w-4 h-4" />
              <span>Kiểm thử thông báo</span>
            </button>
          </div>

          {/* Quick presets */}
          <div className="space-y-2">
            <div className="text-xs font-semibold text-ink-muted">Gửi nhanh thông báo bàn chơi</div>
            <div className="grid sm:grid-cols-3 gap-2">
              {QUICK_PRESETS.map((p) => (
                <button
                  key={p.title}
                  type="button"
                  onClick={() =>
                    onSendNotification({
                      title: p.title,
                      message: p.message,
                      severity: p.severity,
                      broadcast: Boolean(roomCode),
                      speak,
                    })
                  }
                  className="text-left p-2.5 rounded-xl border border-hairline bg-surface-elevated hover:border-amber-500/40 transition-colors"
                >
                  <div className="text-xs font-semibold text-ink">{p.title}</div>
                  <div className="text-[11px] text-ink-muted line-clamp-2 mt-0.5">{p.message}</div>
                </button>
              ))}
            </div>
          </div>

          {/* Custom notification composer */}
          <form onSubmit={handleSubmit} className="space-y-3 pt-3 border-t border-hairline">
            <div className="text-xs font-semibold text-ink">Soạn thông báo tùy chỉnh</div>
            <div className="grid sm:grid-cols-3 gap-2.5">
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Tiêu đề ngắn..."
                maxLength={80}
                className="sm:col-span-2 px-3.5 py-2.5 rounded-xl bg-canvas border border-hairline text-sm text-ink placeholder:text-ink-muted focus:outline-none focus:border-amber-500"
              />
              <select
                aria-label="Mức độ thông báo"
                value={severity}
                onChange={(e) => setSeverity(e.target.value as NotificationSeverity)}
                className="px-3 py-2.5 rounded-xl bg-canvas border border-hairline text-sm text-ink focus:outline-none focus:border-amber-500"
              >
                <option value="info">Thông tin</option>
                <option value="success">Hoàn tất</option>
                <option value="warning">Lưu ý</option>
                <option value="danger">Khẩn cấp</option>
              </select>
            </div>
            <textarea
              rows={2}
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              placeholder="Nội dung gửi tới bàn chơi..."
              maxLength={280}
              className="w-full px-3.5 py-2.5 rounded-xl bg-canvas border border-hairline text-sm text-ink placeholder:text-ink-muted focus:outline-none focus:border-amber-500"
            />
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-4 text-xs text-ink-muted">
                <label className="inline-flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={broadcast && Boolean(roomCode)}
                    disabled={!roomCode}
                    onChange={(e) => setBroadcast(e.target.checked)}
                    className="rounded accent-amber-500"
                  />
                  <span>Đẩy tới máy người chơi ({onlineCount})</span>
                </label>
                <label className="inline-flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={speak}
                    onChange={(e) => setSpeak(e.target.checked)}
                    className="rounded accent-amber-500"
                  />
                  <span>Đọc to (TTS)</span>
                </label>
              </div>
              <button
                type="submit"
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-accent text-white text-xs font-semibold hover:opacity-95 transition-opacity"
              >
                <Send className="w-3.5 h-3.5" />
                <span>Gửi thông báo</span>
              </button>
            </div>
          </form>

          {/* Notification history */}
          <div className="space-y-2 pt-3 border-t border-hairline">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-ink">Lịch sử gửi ({history.length})</span>
              {history.length > 0 && (
                <button
                  type="button"
                  onClick={onClearHistory}
                  className="text-xs text-ink-muted hover:text-danger transition-colors"
                >
                  Xóa lịch sử
                </button>
              )}
            </div>
            {history.length === 0 ? (
              <p className="text-xs text-ink-muted py-4 text-center">Chưa có thông báo nào được gửi trong phiên này.</p>
            ) : (
              <div className="space-y-2 max-h-52 overflow-y-auto thin-scroll pr-1">
                {history.map((item) => (
                  <div key={item.id} className="p-3 rounded-xl bg-surface-elevated border border-hairline text-xs">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-ink">{item.title}</span>
                      <span className="text-[11px] text-ink-muted font-tabular">
                        {new Date(item.timestamp).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit', second: '2-digit' })}
                      </span>
                    </div>
                    {item.message && <p className="text-ink-muted mt-1">{item.message}</p>}
                    <div className="text-[11px] text-ink-muted mt-1.5 flex items-center gap-2">
                      <span>{item.source === 'broadcast' ? 'Phát tới bàn' : item.source === 'system' ? 'Hệ thống' : 'Nội bộ'}</span>
                      {typeof item.deliveredCount === 'number' && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="text-safe">Đã nhận: {item.deliveredCount} máy</span>
                        </>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
