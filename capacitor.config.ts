import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.riegopro.app',
  appName: 'RiegoPro',
  webDir: 'dist',
  server: {
    androidScheme: 'https',
  },
  android: {
    allowMixedContent: false,
    backgroundColor: '#262626',
  },
  plugins: {
    StatusBar: {
      style: 'DARK',
      backgroundColor: '#262626',
      overlaysWebView: false,
    },
    SplashScreen: {
      launchShowDuration: 1200,
      launchAutoHide: true,
      backgroundColor: '#262626',
      androidSplashResourceName: 'splash',
      showSpinner: false,
    },
  },
};

export default config;
