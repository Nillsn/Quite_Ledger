import type { CapacitorConfig } from "@capacitor/cli";

const config: CapacitorConfig = {
  appId: "com.quiteledger.app",
  appName: "QuiteLedger",
  webDir: "out",
  server: {
    androidScheme: "https",
  },
};

export default config;
