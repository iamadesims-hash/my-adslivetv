function googleCastStub() {
  return {
    name: "google-cast-optional-stub",
    resolveId(id) {
      if (id === "@videojs/google-cast") return "\0virtual:google-cast-stub";
      return null;
    },
    load(id) {
      if (id === "\0virtual:google-cast-stub") {
        return "export class GoogleCastExtension {} export default {};";
      }
      return null;
    },
  };
}

import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import path from 'path';
import {defineConfig} from 'vite';

export default defineConfig(() => {
  return {
    plugins: [googleCastStub(), react(), tailwindcss()],
    resolve: {
      alias: {
        '@': path.resolve(__dirname, '.'),
      },
    },
    server: {
    allowedHosts: ["app.adslivetv.xyz", "adslivetv.xyz", ".adslivetv.xyz", "localhost", "127.0.0.1"],
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modifyâfile watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
      // Disable file watching when DISABLE_HMR is true to save CPU during agent edits.
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
