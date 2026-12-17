import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { Toaster } from 'sonner'
import App from './App'
import './index.css'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
    <Toaster
      theme="dark"
      position="bottom-left"
      closeButton
      duration={2600}
      offset={{ left: 20, bottom: 20 }}
      toastOptions={{
        className: 'factible-toast',
        classNames: {
          toast: 'factible-toast-surface',
          title: 'factible-toast-title',
          description: 'factible-toast-desc',
          closeButton: 'factible-toast-close',
        },
      }}
    />
  </StrictMode>,
)

if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').catch(() => {
      // La app sigue funcionando sin modo offline.
    })
  })
}
