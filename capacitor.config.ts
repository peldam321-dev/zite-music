import type { CapacitorConfig } from '@capacitor/cli'

const config: CapacitorConfig = {
  appId: 'com.zitemusic.app',
  appName: 'Zite',
  webDir: 'dist',
  backgroundColor: '#050705',
  server: {
    // Load the live production Zite web app so Vercel APIs (/api/lyrics, /api/vibe-*,
    // /api/trending-live, /api/new-releases) and Supabase OAuth work seamlessly,
    // and every Vercel deploy updates both Android & iOS instantly.
    url: 'https://zite-music.vercel.app',
    cleartext: false,
    androidScheme: 'https',
    iosScheme: 'https',
    allowNavigation: [
      'zite-music.vercel.app',
      '*.supabase.co',
      'accounts.google.com',
      '*.google.com',
    ],
  },
  android: {
    backgroundColor: '#050705',
    allowMixedContent: false,
    captureInput: true,
    webContentsDebuggingEnabled: false,
  },
  ios: {
    backgroundColor: '#050705',
    contentInset: 'automatic',
    allowsLinkPreview: false,
    preferredContentMode: 'mobile',
  },
  plugins: {
    SplashScreen: {
      launchShowDuration: 900,
      launchAutoHide: true,
      backgroundColor: '#000000',
      showSpinner: false,
      androidSplashResourceName: 'splash',
      splashFullScreen: true,
      splashImmersive: true,
    },
    StatusBar: {
      style: 'DARK',
      backgroundColor: '#050705',
      overlaysWebView: false,
    },
  },
}

export default config
