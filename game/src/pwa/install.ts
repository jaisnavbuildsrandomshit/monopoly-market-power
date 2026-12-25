import { create } from 'zustand';

// Whether the game can be put on the home screen. The browser says so once, early, so this listens from
// the start and Settings offers it later.

interface InstallPrompt extends Event {
  prompt(): Promise<unknown>;
}

/** `prompt`: the browser can ask. `ios`: it has to be done by hand. */
export const useInstall = create<{ prompt: InstallPrompt | null; ios: boolean }>(() => ({ prompt: null, ios: false }));

export function watchInstall() {
  try {
    if (window.top !== window) return;
    const apple = /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
    const installed = window.matchMedia('(display-mode: standalone), (display-mode: fullscreen)').matches || !!(navigator as Navigator & { standalone?: boolean }).standalone;
    useInstall.setState({ ios: apple && !installed && location.protocol === 'https:' });
    window.addEventListener('beforeinstallprompt', (e) => {
      e.preventDefault();
      useInstall.setState({ prompt: e as InstallPrompt });
    });
    window.addEventListener('appinstalled', () => useInstall.setState({ prompt: null, ios: false }));
  } catch {
    /* a sandboxed frame */
  }
}

export function install() {
  const prompt = useInstall.getState().prompt;
  if (!prompt) return;
  // A prompt can be used once.
  useInstall.setState({ prompt: null });
  void prompt.prompt().catch(() => undefined);
}
