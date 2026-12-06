import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { registerSW } from 'virtual:pwa-register';
import App from './App.tsx';
import { AuthProvider } from './context/AuthContext.tsx';
import { LanguageProvider } from './context/LanguageContext.tsx';
import './index.css';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

declare global {
  interface Window {
    __pwaDeferredPrompt?: BeforeInstallPromptEvent | null;
    __pwaInstalled?: boolean;
  }
}

// Capture beforeinstallprompt early before React mounts so it is never missed
window.addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault();
  window.__pwaDeferredPrompt = e as BeforeInstallPromptEvent;
  console.info('[PWA] beforeinstallprompt captured and ready for installation.');
  window.dispatchEvent(new CustomEvent('pwa-prompt-available'));
});

window.addEventListener('appinstalled', () => {
  window.__pwaDeferredPrompt = null;
  window.__pwaInstalled = true;
  console.info('[PWA] App installed successfully.');
  window.dispatchEvent(new CustomEvent('pwa-app-installed'));
});

async function runPwaDiagnostics() {
  if (!window.isSecureContext) {
    console.warn('[PWA] App is not in a secure HTTPS context; installation requires HTTPS.');
  }

  const manifestLink = document.querySelector<HTMLLinkElement>('link[rel="manifest"]');
  if (!manifestLink) {
    console.error('[PWA] Missing <link rel="manifest"> in document head.');
    return;
  }

  try {
    const res = await fetch(manifestLink.href, { cache: 'no-store' });
    if (!res.ok) {
      console.error(`[PWA] Failed to fetch manifest (${res.status}): ${manifestLink.href}`);
      return;
    }
    const manifest = (await res.json()) as {
      name?: string;
      short_name?: string;
      start_url?: string;
      display?: string;
      icons?: Array<{ src: string; sizes?: string }>;
    };

    if (!manifest.name || !manifest.short_name || !manifest.start_url) {
      console.warn('[PWA] Manifest is missing required metadata fields.', manifest);
    }

    if (Array.isArray(manifest.icons)) {
      await Promise.all(
        manifest.icons.map(async (icon) => {
          try {
            const iconRes = await fetch(icon.src, { method: 'HEAD' });
            if (!iconRes.ok) {
              console.error(`[PWA] Manifest icon failed to load (${iconRes.status}): ${icon.src}`);
            }
          } catch (err) {
            console.error(`[PWA] Manifest icon request failed: ${icon.src}`, err);
          }
        })
      );
    }
  } catch (err) {
    console.error('[PWA] Error validating manifest.webmanifest:', err);
  }
}

if ('serviceWorker' in navigator) {
  registerSW({
    immediate: true,
    onRegisteredSW(swUrl, registration) {
      console.info('[PWA] Service Worker registered:', swUrl);
      if (registration) {
        setInterval(() => {
          registration.update().catch(() => {
            // Ignore transient offline errors during background update check
          });
        }, 60 * 60 * 1000);
      }
    },
    onRegisterError(error) {
      console.error('[PWA] Service Worker registration error:', error);
    },
  });
} else {
  console.warn('[PWA] Service Worker API is not supported in this browser.');
}

void runPwaDiagnostics();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <LanguageProvider>
      <AuthProvider>
        <App />
      </AuthProvider>
    </LanguageProvider>
  </StrictMode>
);
