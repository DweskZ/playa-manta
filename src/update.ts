const RESUME = 'playa:resume';
const CHECK_MS = 45_000;

/** True once after a reload started from the update button, so the player goes straight back in. */
export function shouldResume(): boolean {
  const resume = sessionStorage.getItem(RESUME) === '1';
  sessionStorage.removeItem(RESUME);
  return resume;
}

function reload(): void {
  sessionStorage.setItem(RESUME, '1');
  location.reload();
}

/** Looks for a newer build. Players choose when to update; the projector updates on its own. */
export function watchForUpdates(root: HTMLElement, automatic: boolean): void {
  const current = document.querySelector<HTMLScriptElement>('script[type=module][src*="/assets/"]')?.getAttribute('src');
  if (!current) return;
  const timer = window.setInterval(async () => {
    if (document.hidden) return;
    const page = await fetch('/', { cache: 'no-store' }).then((r) => (r.ok ? r.text() : '')).catch(() => '');
    if (!page.includes('/assets/') || page.includes(current)) return;
    clearInterval(timer);
    if (automatic) {
      reload();
      return;
    }
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'pm-btn pm-update';
    button.textContent = 'Hay mejoras: actualizar';
    button.addEventListener('click', reload);
    root.append(button);
  }, CHECK_MS);
}
