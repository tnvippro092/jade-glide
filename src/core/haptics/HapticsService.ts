import { Capacitor } from '@capacitor/core';
import { Haptics, ImpactStyle, NotificationType } from '@capacitor/haptics';

/** Optional configuration overrides for HapticsService. */
export interface HapticsServiceOptions {
  enabled?: boolean;
  isNative?: () => boolean;
}

/**
 * Tactile feedback wrapper using Capacitor Haptics on native platforms and
 * navigator.vibrate on mobile web browsers, safely no-oping when unsupported.
 */
export class HapticsService {
  private enabled: boolean;
  private readonly isNative: () => boolean;

  constructor(options: HapticsServiceOptions = {}) {
    this.enabled = options.enabled ?? true;
    this.isNative = options.isNative ?? (() => Capacitor.isNativePlatform());
  }

  /** Enable or disable haptic feedback. */
  setEnabled(on: boolean): void {
    this.enabled = on;
  }

  /** Return whether haptic feedback is currently enabled. */
  isEnabled(): boolean {
    return this.enabled;
  }

  /** Trigger a subtle tactile tap (tile clear, UI press). */
  light(): void {
    this.triggerImpact(ImpactStyle.Light, 10);
  }

  /** Trigger a moderate tactile pulse (frost thaw, chest claim). */
  medium(): void {
    this.triggerImpact(ImpactStyle.Medium, 20);
  }

  /** Trigger a resonant impact (seal shatter, Breakthrough). */
  heavy(): void {
    this.triggerImpact(ImpactStyle.Heavy, 35);
  }

  /** Trigger a sharp error feedback pulse (blocked tile tap). */
  error(): void {
    if (!this.enabled) {
      return;
    }
    if (this.isNative()) {
      void Haptics.notification({ type: NotificationType.Error }).catch(() => {});
      return;
    }
    this.vibrateWeb([25, 35, 25]);
  }

  private triggerImpact(style: ImpactStyle, webDurationMs: number): void {
    if (!this.enabled) {
      return;
    }
    if (this.isNative()) {
      void Haptics.impact({ style }).catch(() => {});
      return;
    }
    this.vibrateWeb(webDurationMs);
  }

  private vibrateWeb(pattern: number | number[]): void {
    try {
      if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
        navigator.vibrate(pattern);
      }
    } catch {
      // Ignore unsupported browser vibration exceptions.
    }
  }
}
