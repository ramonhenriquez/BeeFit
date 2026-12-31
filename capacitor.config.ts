import type { CapacitorConfig } from '@capacitor/cli';

// appId and androidScheme/hostname define the WebView origin that owns saved data
// (localStorage). Changing them after release makes existing on-device data unreachable.
const config: CapacitorConfig = {
  appId: 'io.github.ramonhenriquez.beefit',
  appName: 'BeeFit',
  webDir: 'dist',
  plugins: {
    SystemBars: { insetsHandling: 'native', initialViewportFitValueHint: 'cover' },
  },
};

export default config;
