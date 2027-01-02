import { PROBLEMS, WINDOW_PROBLEMS } from '../tools/site/account.mjs';

const GOALS = ['editor', 'account', 'window'];

/** The words in the address as a known one, or null. */
export const problemOf = (search: string, words = PROBLEMS): string | null => {
  const word = new URLSearchParams(search).get('problem') ?? '';
  return Object.hasOwn(words, word) ? words[word as keyof typeof words] : null;
};

/** The login page: says what went wrong, and lets someone who is logged in go straight on. */
export function startLogin(): void {
  const done = document.querySelector('[data-login-done]');
  if (done) {
    const wrong = problemOf(location.search, WINDOW_PROBLEMS);
    if (wrong) {
      done.querySelector('h1')!.textContent = "That didn't work";
      done.querySelector('.wrong')!.textContent = wrong;
      return;
    }
    new BroadcastChannel('map-maker').postMessage('login');
    return;
  }
  const box = document.querySelector<HTMLElement>('.login');
  if (!box) return;
  const asked = new URLSearchParams(location.search).get('to') ?? '', to = GOALS.includes(asked) ? asked : 'editor', problem = problemOf(location.search);
  for (const a of box.querySelectorAll<HTMLAnchorElement>('[data-way]')) a.search = `?to=${to}`;
  if (problem) box.querySelector('.wrong')!.textContent = problem;
  // A window opened from the editor is there to log in again, maybe as somebody else.
  if (problem || to === 'window') return;
  const look = async () => { if ((await fetch('/api/my/account')).ok) location.replace(`/${to}/`); };
  look().catch(() => { /* the buttons are there */ });
}
