// https://v2.quasar.dev/quasar-cli-vite/quasar-config-file
import { defineConfig } from '#q-app'

export default defineConfig(() => {
  return {
    boot: [],

    css: ['app.scss'],

    extras: ['roboto-font', 'material-icons', 'mdi-v7'],

    build: {
      target: {},
      vueRouterMode: 'hash' // hash mode is required for Electron file:// loading
    },

    devServer: {
      open: true
    },

    framework: {
      config: {
        dark: true,
        brand: {
          primary: '#c8892b',
          secondary: '#3a6b7c',
          accent: '#9b4dca',
          dark: '#16130f',
          'dark-page': '#0e0c0a',
          positive: '#4caf50',
          negative: '#d9534f',
          info: '#4aa3c7',
          warning: '#e0a526'
        }
      },
      lang: 'th',
      plugins: ['Notify', 'Dialog', 'LocalStorage']
    },

    animations: [],

    electron: {
      preloadScripts: ['electron-preload'],
      inspectPort: 5858,
      bundler: 'builder',
      builder: {
        appId: 'com.thedyingdawn.game',
        productName: 'The Dying Dawn',
        win: { target: 'nsis' },
        nsis: { oneClick: false, allowToChangeInstallationDirectory: true }
      }
    }
  }
})
