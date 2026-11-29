import { makeId } from './gameEngine';
import type { NotificationRecord, NotificationSeverity } from './types';

export interface NotificationDraft {
  title: string;
  message: string;
  severity?: NotificationSeverity;
  source?: 'local' | 'broadcast' | 'system';
  deliveredCount?: number;
}

export function createNotificationRecord(draft: NotificationDraft): NotificationRecord {
  const title = Array.from(String(draft.title || 'Thông báo').trim()).slice(0, 80).join('');
  const message = Array.from(String(draft.message || '').trim()).slice(0, 280).join('');
  return {
    id: makeId('ntf'),
    title: title || 'Thông báo',
    message,
    severity: draft.severity ?? 'info',
    timestamp: Date.now(),
    source: draft.source ?? 'local',
    deliveredCount: draft.deliveredCount,
  };
}

export function appendNotificationHistory(
  history: NotificationRecord[],
  record: NotificationRecord,
  maxItems = 40,
): NotificationRecord[] {
  // Deduplicate exact same title+message sent within 1.2 seconds
  const last = history[0];
  if (
    last &&
    last.title === record.title &&
    last.message === record.message &&
    Math.abs(record.timestamp - last.timestamp) < 1200
  ) {
    return history;
  }
  return [record, ...history].slice(0, maxItems);
}

export type SoundCue = 'dawn' | 'night' | 'alert' | 'timer_warn' | 'timer_end' | 'victory';

export function playSoundCue(cue: SoundCue, enabled = true): boolean {
  if (!enabled || typeof window === 'undefined') return false;
  const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtx) return false;
  try {
    const ctx = new AudioCtx();
    const now = ctx.currentTime;
    const playTone = (freq: number, start: number, duration: number, type: OscillatorType = 'sine', gainVal = 0.08) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, start);
      gain.gain.setValueAtTime(0.001, start);
      gain.gain.exponentialRampToValueAtTime(gainVal, start + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(start);
      osc.stop(start + duration + 0.02);
    };

    switch (cue) {
      case 'dawn':
        playTone(440, now, 0.25, 'triangle', 0.09);
        playTone(554.37, now + 0.14, 0.3, 'triangle', 0.09);
        playTone(659.25, now + 0.28, 0.45, 'triangle', 0.1);
        break;
      case 'night':
        playTone(392, now, 0.3, 'sine', 0.07);
        playTone(311.13, now + 0.2, 0.45, 'sine', 0.07);
        break;
      case 'timer_warn':
        playTone(740, now, 0.14, 'sine', 0.08);
        playTone(740, now + 0.2, 0.14, 'sine', 0.08);
        break;
      case 'timer_end':
        playTone(523.25, now, 0.18, 'square', 0.05);
        playTone(392, now + 0.2, 0.18, 'square', 0.05);
        playTone(329.63, now + 0.4, 0.35, 'square', 0.05);
        break;
      case 'victory':
        playTone(523.25, now, 0.2, 'triangle', 0.09);
        playTone(659.25, now + 0.14, 0.2, 'triangle', 0.09);
        playTone(783.99, now + 0.28, 0.25, 'triangle', 0.09);
        playTone(1046.5, now + 0.44, 0.55, 'triangle', 0.11);
        break;
      default:
        playTone(587.33, now, 0.18, 'sine', 0.08);
        playTone(880, now + 0.12, 0.22, 'sine', 0.07);
        break;
    }

    setTimeout(() => {
      ctx.close().catch(() => {});
    }, 1200);
    return true;
  } catch {
    return false;
  }
}

export function speakVietnamese(text: string): boolean {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return false;
  try {
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = 'vi-VN';
    utterance.rate = 1.02;
    window.speechSynthesis.speak(utterance);
    return true;
  } catch {
    return false;
  }
}

export async function requestBrowserNotificationPermission(): Promise<NotificationPermission | 'unsupported'> {
  if (typeof window === 'undefined' || !('Notification' in window)) return 'unsupported';
  if (Notification.permission === 'granted') return 'granted';
  try {
    return await Notification.requestPermission();
  } catch {
    return 'denied';
  }
}

export function dispatchBrowserNotification(title: string, body: string): boolean {
  if (typeof window === 'undefined' || !('Notification' in window)) return false;
  if (Notification.permission !== 'granted') return false;
  try {
    new Notification(title, { body, silent: false });
    return true;
  } catch {
    return false;
  }
}

export function formatClock(seconds: number): string {
  const safe = Math.max(0, Math.floor(seconds));
  const m = String(Math.floor(safe / 60)).padStart(2, '0');
  const s = String(safe % 60).padStart(2, '0');
  return `${m}:${s}`;
}
