import { useCallback, useEffect, useState } from 'react';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

export function usePWAInstall() {
  const [deferredPrompt, setDeferredPrompt] =
    useState<BeforeInstallPromptEvent | null>(() =>
      typeof window !== 'undefined' ? window.__pwaDeferredPrompt ?? null : null
    );
  const [isInstalled, setIsInstalled] = useState(false);
  const [justInstalled, setJustInstalled] = useState(false);
  const [isInstalling, setIsInstalling] = useState(false);
  const [isIOS, setIsIOS] = useState(false);
  const [canShowAndroidFallback, setCanShowAndroidFallback] = useState(false);
  const [isInIframe, setIsInIframe] = useState(false);

  useEffect(() => {
    const standaloneMedia = window.matchMedia('(display-mode: standalone)');
    const checkStandalone = () =>
      standaloneMedia.matches ||
      (window.navigator as Navigator & { standalone?: boolean }).standalone === true ||
      window.__pwaInstalled === true;

    const alreadyStandalone = checkStandalone();
    setIsInstalled(alreadyStandalone);

    const ua = window.navigator.userAgent.toLowerCase();
    const isIOSDevice = /iphone|ipad|ipod/.test(ua);
    const isAndroidDevice = /android/.test(ua);
    const isChromiumBrowser =
      /chrome|crios|edg|samsungbrowser|opr/.test(ua) && !/firefox|fxios/.test(ua);
    const hasSwSupport = 'serviceWorker' in navigator;
    const hasManifestLink = !!document.querySelector('link[rel="manifest"]');
    const eligibleChromium =
      !alreadyStandalone &&
      !isIOSDevice &&
      window.isSecureContext &&
      hasSwSupport &&
      hasManifestLink &&
      (isAndroidDevice || isChromiumBrowser);

    setIsIOS(isIOSDevice && !alreadyStandalone);
    setCanShowAndroidFallback(eligibleChromium);
    try {
      setIsInIframe(window.self !== window.top);
    } catch {
      setIsInIframe(true);
    }

    if (window.__pwaDeferredPrompt) {
      setDeferredPrompt(window.__pwaDeferredPrompt);
    }

    const handleBeforeInstallPrompt = (e: Event) => {
      e.preventDefault();
      window.__pwaDeferredPrompt = e as BeforeInstallPromptEvent;
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    };

    const handleGlobalPromptReady = () => {
      if (window.__pwaDeferredPrompt) {
        setDeferredPrompt(window.__pwaDeferredPrompt);
      }
    };

    const handleAppInstalled = () => {
      window.__pwaDeferredPrompt = null;
      window.__pwaInstalled = true;
      setIsInstalled(true);
      setJustInstalled(true);
      setIsInstalling(false);
      setDeferredPrompt(null);
      setCanShowAndroidFallback(false);
    };

    const handleDisplayModeChange = () => {
      if (checkStandalone()) {
        setIsInstalled(true);
        setDeferredPrompt(null);
        setCanShowAndroidFallback(false);
      }
    };

    window.addEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
    window.addEventListener('pwa-prompt-available', handleGlobalPromptReady);
    window.addEventListener('appinstalled', handleAppInstalled);
    window.addEventListener('pwa-app-installed', handleAppInstalled);
    standaloneMedia.addEventListener('change', handleDisplayModeChange);

    return () => {
      window.removeEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
      window.removeEventListener('pwa-prompt-available', handleGlobalPromptReady);
      window.removeEventListener('appinstalled', handleAppInstalled);
      window.removeEventListener('pwa-app-installed', handleAppInstalled);
      standaloneMedia.removeEventListener('change', handleDisplayModeChange);
    };
  }, []);

  const install = useCallback(async () => {
    const promptEvent = deferredPrompt ?? window.__pwaDeferredPrompt ?? null;
    if (!promptEvent || isInstalling) return false;
    setIsInstalling(true);
    try {
      await promptEvent.prompt();
      const { outcome } = await promptEvent.userChoice;
      if (outcome === 'accepted') {
        window.__pwaDeferredPrompt = null;
        window.__pwaInstalled = true;
        setIsInstalled(true);
        setJustInstalled(true);
        setDeferredPrompt(null);
        setCanShowAndroidFallback(false);
        return true;
      }
      return false;
    } catch (err) {
      console.warn('[PWA] Install prompt error:', err);
      return false;
    } finally {
      setIsInstalling(false);
    }
  }, [deferredPrompt, isInstalling]);

  const dismissInstalledNotice = useCallback(() => {
    setJustInstalled(false);
  }, []);

  return {
    isInstallable: !!deferredPrompt && !isInstalled,
    canShowAndroidFallback: canShowAndroidFallback && !isInstalled,
    isInstalled,
    justInstalled,
    isInstalling,
    isIOS: isIOS && !isInstalled,
    isInIframe,
    install,
    dismissInstalledNotice,
  };
}
