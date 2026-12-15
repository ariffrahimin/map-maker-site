import { formatSize } from './format';

type Platform = 'mac' | 'windows';
interface GateBody {
  name: string;
  version: string | null;
  files: { platform: Platform; sizeBytes: number }[];
}
type State = 'loading' | 'locked' | 'wrong' | 'throttled' | 'unlocked' | 'not-ready';

const MESSAGES = {
  wrong: "That code isn't known here. Check it and try again.",
  throttled: 'Too many tries. Wait ten minutes and try again.',
  notReady: "The downloads aren't ready yet. Please try again later.",
};

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const gate = $('gate');
const form = $<HTMLFormElement>('gate-form');
const input = $<HTMLInputElement>('code');
const unlock = $<HTMLButtonElement>('unlock');
const lock = $<HTMLButtonElement>('lock');
const message = $('gate-message');
const welcome = $('welcome-name');

function render(state: State, body?: GateBody, text = ''): void {
  message.textContent = text;
  if (body && (state === 'unlocked' || state === 'not-ready')) {
    welcome.textContent = body.name;
    for (const el of document.querySelectorAll('[data-version]')) el.textContent = body.version ?? '';
    for (const platform of ['mac', 'windows'] as const) {
      const file = body.files.find((f) => f.platform === platform);
      const size = document.querySelector(`[data-size="${platform}"]`);
      if (size) size.textContent = file ? formatSize(file.sizeBytes) : '';
    }
  }
  gate.dataset.state = state;
}

function showGate(body: GateBody): void {
  const ready = (['mac', 'windows'] as const).every((p) => body.files.some((f) => f.platform === p));
  render(ready ? 'unlocked' : 'not-ready', body);
}

async function checkSession(): Promise<void> {
  try {
    const res = await fetch('/api/session', { credentials: 'same-origin' });
    if (res.status === 200) return showGate((await res.json()) as GateBody);
  } catch {
    // fall through to locked
  }
  render('locked');
}

async function checkVersion(): Promise<void> {
  try {
    const res = await fetch('/api/version', { credentials: 'same-origin' });
    if (res.status !== 200) return;
    const { version } = (await res.json()) as { version?: unknown };
    if (typeof version === 'string' && version) $('hero-version').textContent = `test build ${version}`;
  } catch {
    // leave the plain label
  }
}

form.addEventListener('submit', async (event) => {
  event.preventDefault();
  if (unlock.disabled) return;
  unlock.disabled = true;
  try {
    const res = await fetch('/api/unlock', {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ code: input.value }),
    });
    if (res.status === 200) {
      showGate((await res.json()) as GateBody);
    } else if (res.status === 400 || res.status === 401) {
      render('wrong', undefined, MESSAGES.wrong);
      input.focus();
    } else if (res.status === 429) {
      render('throttled', undefined, MESSAGES.throttled);
      input.focus();
    } else {
      render('locked', undefined, MESSAGES.notReady);
    }
  } catch {
    render('locked', undefined, MESSAGES.notReady);
  } finally {
    unlock.disabled = false;
  }
});

lock.addEventListener('click', async () => {
  lock.disabled = true;
  try {
    await fetch('/api/lock', { method: 'POST', credentials: 'same-origin' });
  } catch {
    // the cookie may remain; the page still returns to the locked view
  }
  lock.disabled = false;
  input.value = '';
  render('locked');
});

void checkVersion();
void checkSession().then(() => {
  unlock.disabled = false;
});
