import React from 'react';
import { Bell, BookOpen, Moon, QrCode, ScrollText, SlidersHorizontal, Sun, Undo2 } from 'lucide-react';
import type { GamePhase, HostTab } from '../engine/types';

interface TopNavProps {
  activeTab: HostTab;
  onTabChange: (tab: HostTab) => void;
  phase: GamePhase;
  day: number;
  primaryActionLabel: string;
  onPrimaryAction: () => void;
  roomCode: string | null;
  onlineCount: number;
  canUndo: boolean;
  onUndo: () => void;
  onOpenWiki: () => void;
  onOpenRoom: () => void;
  onOpenNotifications: () => void;
  unreadNotifications: number;
  darkMode: boolean;
  onToggleTheme: () => void;
}

const NAV_ITEMS: { id: HostTab; label: string; icon: React.FC<{ className?: string }> }[] = [
  { id: 'setup', label: 'Thiết lập', icon: SlidersHorizontal },
  { id: 'night', label: 'Ban đêm', icon: Moon },
  { id: 'board', label: 'Ban ngày', icon: Sun },
  { id: 'log', label: 'Nhật ký', icon: ScrollText },
];

export const TopNav: React.FC<TopNavProps> = ({
  activeTab,
  onTabChange,
  phase,
  day,
  primaryActionLabel,
  onPrimaryAction,
  roomCode,
  onlineCount,
  canUndo,
  onUndo,
  onOpenWiki,
  onOpenRoom,
  onOpenNotifications,
  unreadNotifications,
  darkMode,
  onToggleTheme,
}) => {
  const phaseLabel =
    phase === 'night'
      ? `Đêm ${day}`
      : phase === 'day'
        ? `Ngày ${day}`
        : phase === 'ended'
          ? 'Đã kết thúc'
          : 'Chuẩn bị';

  return (
    <>
      {/* Desktop 3-Zone Top Bar & Compact Mobile Header */}
      <header className="sticky top-0 z-30 border-b border-hairline bg-surface/92 backdrop-blur-md">
        <div className="max-w-6xl mx-auto px-4 md:px-6 h-12 md:h-16 flex items-center justify-between gap-4 md:gap-8">
          {/* Zone 1: Clean single-line brand wordmark */}
          <button
            type="button"
            onClick={() => onTabChange('setup')}
            className="font-display text-lg md:text-xl font-bold tracking-tight text-ink whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500 rounded-md"
          >
            Ma Sói
          </button>

          {/* Zone 2: Desktop 4 clean single-line text navigation tabs */}
          <nav aria-label="Điều hướng chính" className="hidden md:flex items-center gap-7">
            {NAV_ITEMS.map((item) => {
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onTabChange(item.id)}
                  className={`relative py-1.5 text-sm font-semibold whitespace-nowrap shrink-0 transition-colors ${
                    active ? 'text-accent' : 'text-ink-muted hover:text-ink'
                  }`}
                >
                  {item.label}
                  {active && (
                    <span className="absolute left-0 right-0 -bottom-[17px] h-0.5 bg-accent rounded-full" />
                  )}
                </button>
              );
            })}
          </nav>

          {/* Zone 3: Single Primary Offline GM Action */}
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onOpenNotifications}
              aria-label="Mở trung tâm thông báo"
              className="md:hidden relative inline-flex items-center justify-center min-w-[40px] min-h-[40px] rounded-xl text-ink-muted hover:text-ink hover:bg-surface-muted transition-colors"
            >
              <Bell className="w-4 h-4" />
              {unreadNotifications > 0 && (
                <span className="absolute top-1.5 right-1.5 min-w-[16px] h-4 px-1 rounded-full bg-danger text-white text-[10px] font-bold flex items-center justify-center font-tabular">
                  {unreadNotifications > 9 ? '9+' : unreadNotifications}
                </span>
              )}
            </button>
            <button
              type="button"
              onClick={onPrimaryAction}
              className="px-3.5 py-2 text-xs md:text-sm font-semibold rounded-xl bg-accent text-white hover:opacity-95 transition-opacity whitespace-nowrap shrink-0"
            >
              {primaryActionLabel}
            </button>
          </div>
        </div>
      </header>

      {/* Subtle Workspace Context Strip below header (fits cleanly on 390px mobile without clipping) */}
      <div className="border-b border-hairline bg-canvas">
        <div className="max-w-6xl mx-auto px-4 md:px-6 py-2 flex items-center justify-between gap-2 text-xs text-ink-muted">
          <div className="flex items-center gap-2 min-w-0 truncate">
            <span className="font-semibold text-ink shrink-0">{phaseLabel}</span>
            <span aria-hidden="true" className="hidden sm:inline">·</span>
            <span className="hidden sm:inline truncate">Quản trò Offline</span>
            {roomCode && (
              <>
                <span aria-hidden="true">·</span>
                <span className="text-safe font-medium truncate font-tabular">
                  #{roomCode} ({onlineCount})
                </span>
              </>
            )}
          </div>

          <div className="flex items-center gap-1 sm:gap-1.5 shrink-0">
            <button
              type="button"
              onClick={onOpenNotifications}
              className="hidden md:inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg hover:bg-surface-muted text-ink-muted hover:text-ink font-medium whitespace-nowrap transition-colors"
            >
              <Bell className="w-3.5 h-3.5" />
              <span>Thông báo{unreadNotifications > 0 ? ` (${unreadNotifications})` : ''}</span>
            </button>
            <button
              type="button"
              onClick={onUndo}
              disabled={!canUndo}
              aria-label="Hoàn tác"
              className="inline-flex items-center gap-1.5 px-2 sm:px-2.5 py-1.5 rounded-lg hover:bg-surface-muted text-ink-muted hover:text-ink disabled:opacity-35 disabled:pointer-events-none font-medium whitespace-nowrap transition-colors"
            >
              <Undo2 className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Hoàn tác</span>
            </button>
            <button
              type="button"
              onClick={onOpenWiki}
              aria-label="Tra cứu luật"
              className="inline-flex items-center gap-1.5 px-2 sm:px-2.5 py-1.5 rounded-lg hover:bg-surface-muted text-ink-muted hover:text-ink font-medium whitespace-nowrap transition-colors"
            >
              <BookOpen className="w-3.5 h-3.5" />
              <span className="sm:hidden">Luật</span>
              <span className="hidden sm:inline">Tra cứu luật</span>
            </button>
            <button
              type="button"
              onClick={onOpenRoom}
              aria-label="Mã QR kết nối người chơi"
              className={`inline-flex items-center gap-1.5 px-2 sm:px-2.5 py-1.5 rounded-lg hover:bg-surface-muted font-medium whitespace-nowrap transition-colors ${
                roomCode ? 'text-safe' : 'text-ink-muted hover:text-ink'
              }`}
            >
              <QrCode className="w-3.5 h-3.5" />
              <span>{roomCode ? `#${roomCode}` : 'QR'}</span>
            </button>
            <button
              type="button"
              onClick={onToggleTheme}
              aria-label={darkMode ? 'Chuyển giao diện sáng' : 'Chuyển giao diện tối'}
              className="inline-flex items-center gap-1.5 px-2 sm:px-2.5 py-1.5 rounded-lg hover:bg-surface-muted text-ink-muted hover:text-ink font-medium whitespace-nowrap transition-colors"
            >
              {darkMode ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
              <span className="hidden sm:inline">{darkMode ? 'Sáng' : 'Tối'}</span>
            </button>
          </div>
        </div>
      </div>

      {/* Mobile Fixed Thumb-Zone Bottom Navigation (compact 56px + safe inset <= 15% total) */}
      <nav
        aria-label="Điều hướng di động"
        className="md:hidden fixed bottom-0 left-0 right-0 z-40 border-t border-hairline bg-surface/95 backdrop-blur-md pb-safe"
      >
        <div className="grid grid-cols-4 h-14">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onTabChange(item.id)}
                className={`flex flex-col items-center justify-center gap-0.5 min-h-[44px] transition-colors ${
                  active ? 'text-accent font-semibold' : 'text-ink-muted'
                }`}
              >
                <Icon className="w-5 h-5" />
                <span className="text-[11px] leading-none">{item.label}</span>
              </button>
            );
          })}
        </div>
      </nav>
    </>
  );
};
