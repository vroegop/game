import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  // Registered in Google Play, so it can never change.
  appId: 'com.vroegop.campfireisles',
  appName: 'Campfire Isles',
  webDir: 'dist',
  backgroundColor: '#1d1238',
  plugins: {
    LocalNotifications: { smallIcon: 'ic_notice', iconColor: '#FF7A3D' },
  },
};

export default config;
