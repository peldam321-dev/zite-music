import { Capacitor } from '@capacitor/core'
import { App as CapApp } from '@capacitor/app'
import { LocalNotifications } from '@capacitor/local-notifications'
import { StatusBar, Style } from '@capacitor/status-bar'
import { SplashScreen } from '@capacitor/splash-screen'

const DAILY_REMINDER_ID = 7001
const DAILY_CHANNEL_ID = 'zite-daily-reminders'

const DAILY_REMINDER_MESSAGES = [
  {
    title: 'Zite · Feel the Music',
    body: 'Stream. Discover. Enjoy. Your daily Afrobeats, Gospel & Vibe mix is ready.',
  },
  {
    title: 'Zite · What Naija Is Playing',
    body: 'Check today’s Top 10 Trending tracks, continuous praise sessions, and fresh drops.',
  },
  {
    title: 'Zite Vibe · Ready When You Are',
    body: 'Pick your mood and let Zite play a continuous flow made just for you.',
  },
]

/**
 * Schedules or cancels Zite's gentle once-a-day reminder notification (6:00 PM local time).
 * On Android APK & iOS, requests notification permission cleanly when enabled.
 */
export async function syncDailyReminderNotification(enabled: boolean): Promise<boolean> {
  if (Capacitor.isNativePlatform()) {
    try {
      await LocalNotifications.cancel({ notifications: [{ id: DAILY_REMINDER_ID }] }).catch(() => {})
      if (!enabled) return true

      let perm = await LocalNotifications.checkPermissions()
      if (perm.display === 'prompt' || perm.display === 'prompt-with-rationale') {
        perm = await LocalNotifications.requestPermissions()
      }
      if (perm.display !== 'granted') return false

      if (Capacitor.getPlatform() === 'android') {
        await LocalNotifications.createChannel({
          id: DAILY_CHANNEL_ID,
          name: 'Zite Daily Reminders',
          description: 'Gentle once-a-day music and podcast reminders from Zite.',
          importance: 3,
          visibility: 1,
          vibration: true,
        }).catch(() => {})
      }

      const pick = DAILY_REMINDER_MESSAGES[new Date().getDate() % DAILY_REMINDER_MESSAGES.length]
      await LocalNotifications.schedule({
        notifications: [
          {
            id: DAILY_REMINDER_ID,
            title: pick.title,
            body: pick.body,
            channelId: DAILY_CHANNEL_ID,
            schedule: {
              on: { hour: 18, minute: 0 },
              repeats: true,
              allowWhileIdle: true,
            },
          },
        ],
      })
      return true
    } catch {
      return false
    }
  }

  // Standard web / Electron desktop permission request when user toggles on in Settings
  if (enabled && typeof window !== 'undefined' && 'Notification' in window) {
    try {
      if (Notification.permission === 'default') {
        const result = await Notification.requestPermission()
        return result === 'granted'
      }
      return Notification.permission === 'granted'
    } catch {
      return false
    }
  }
  return true
}

/**
 * Shows an immediate device-level notification for an important Zite event.
 * Native shells use the local notification channel; browsers use the Web Notification API
 * when the listener has already granted permission.
 */
export function showSystemNotification(title: string, body: string, tag?: string): void {
  if (Capacitor.isNativePlatform()) {
    void LocalNotifications.checkPermissions()
      .then(async (perm) => {
        if (perm.display !== 'granted') return
        if (Capacitor.getPlatform() === 'android') {
          await LocalNotifications.createChannel({
            id: DAILY_CHANNEL_ID,
            name: 'Zite Notifications',
            description: 'Important Zite alerts and updates.',
            importance: 4,
            visibility: 1,
            vibration: true,
          }).catch(() => {})
        }
        await LocalNotifications.schedule({
          notifications: [
            {
              id: Math.floor(Date.now() / 1000) % 2147483000,
              title,
              body,
              channelId: DAILY_CHANNEL_ID,
              schedule: { at: new Date(Date.now() + 300) },
            },
          ],
        })
      })
      .catch(() => {})
    return
  }

  if (typeof window === 'undefined' || !('Notification' in window)) return
  if (Notification.permission !== 'granted') return
  try {
    const notification = new Notification(title, {
      body,
      icon: '/zite-icon-192.png',
      badge: '/zite-icon-192.png',
      tag,
    })
    notification.onclick = () => {
      window.focus()
      notification.close()
    }
  } catch {
    // Some browsers only allow notifications from a service worker; the in-app banner still shows.
  }
}

/**
 * Configures native Android APK & iOS shell behavior:
 * - Dark obsidian status bar & smooth splash handoff
 * - Hardware back-button navigation
 * - First-launch notification permission & gentle once-a-day Zite reminder
 * Safely no-ops when running in a standard web browser.
 */
export function initNativeShell(): void {
  if (!Capacitor.isNativePlatform()) return

  void StatusBar.setStyle({ style: Style.Dark }).catch(() => {})
  if (Capacitor.getPlatform() === 'android') {
    void StatusBar.setBackgroundColor({ color: '#050705' }).catch(() => {})
  }

  void SplashScreen.hide({ fadeOutDuration: 250 }).catch(() => {})

  void CapApp.addListener('backButton', ({ canGoBack }) => {
    if (canGoBack && window.location.pathname !== '/') {
      window.history.back()
    } else {
      void CapApp.minimizeApp()
    }
  })

  // Request notification permission on first native install & schedule daily reminder
  window.setTimeout(() => {
    void syncDailyReminderNotification(true)
  }, 1800)
}
