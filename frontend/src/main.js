import { createApp } from 'vue'
import App from './App.vue'
import './style.css'

function start() {
  createApp(App).mount('#app')
  // smoke tests check this flag to confirm the app booted inside the webview
  window.__APP_MOUNTED__ = true
}

// `npm run dev` then /?demo opens the interface on a synthetic library with
// no Python backend behind it. Development only: the production build drops
// this branch, and the demo module with it.
if (import.meta.env.DEV && new URLSearchParams(location.search).has('demo')) {
  import('./dev/demo.js').then((demo) => {
    demo.install(new URLSearchParams(location.search))
    start()
  })
} else {
  start()
}
