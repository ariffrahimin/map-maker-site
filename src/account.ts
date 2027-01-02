import { problemOf } from './login';

interface Me { id: string; name: string; logins: string[]; limits: { projects: number; bytes: number }; used: { projects: number; bytes: number } }

/** Megabytes as people read them: 0, 0.4, 12. */
export const megabytes = (bytes: number): string => {
  const mb = bytes / 1_000_000;
  return String(mb && mb < 9.95 ? Math.max(0.1, Math.round(mb * 10) / 10) : Math.round(mb));
};
const UNREACHED = "Cartogrim couldn't be reached. Please look at your connection.";

export function startAccount(): void {
  const box = document.querySelector<HTMLElement>('.account');
  if (!box) return;
  const find = <T extends HTMLElement>(what: string, within: HTMLElement = box) => within.querySelector<T>(what)!;
  const wrong = find('.wrong'), again = find('[data-again]');
  let me: Me | null = null, tried = false;
  /** Other windows of this browser hear from here what changed. This one channel both speaks and listens, so the page never hears itself. */
  const windows = new BroadcastChannel('map-maker');

  const show = async () => {
    wrong.textContent = '';
    again.hidden = true;
    try {
      const res = await fetch('/api/my/account');
      if (res.status === 401) { location.replace('/login/?to=account'); return; }
      if (!res.ok) throw new Error(String(res.status));
      me = (await res.json()) as Me;
    } catch {
      wrong.textContent = UNREACHED;
      again.hidden = false;
      return;
    }
    find('h1').textContent = me.name;
    find('[data-name]').textContent = me.name;
    find('[data-used]').textContent = `${me.used.projects} of ${me.limits.projects} projects · ${megabytes(me.used.bytes)} of ${megabytes(me.limits.bytes)} MB`;
    for (const li of box.querySelectorAll<HTMLElement>('[data-login]')) {
      const has = me.logins.includes(li.dataset.login!), add = li.querySelector('a');
      li.toggleAttribute('data-has', has);
      if (!add) continue;
      add.hidden = has;
      add.search = new URLSearchParams({ to: 'add', for: me.id }).toString();
    }
    find('[data-account]').hidden = false;
    wrong.textContent = problemOf(location.search) ?? '';
  };

  /** Changes something on the server: whether it did, could not be reached or refused, or the login had ended. */
  const call = async (path: string, method: string, body: object): Promise<'done' | 'failed' | 'bad' | 'out'> => {
    try {
      const res = await fetch(path, { method, headers: { 'Content-Type': 'application/json', 'X-Account': me!.id }, body: JSON.stringify(body) });
      return res.ok ? 'done' : res.status === 401 ? 'out' : res.status === 400 ? 'bad' : 'failed';
    } catch {
      return 'failed';
    }
  };
  /** Opens one of the questions; true for yes. */
  const ask = (which: string): Promise<boolean> => new Promise((done) => {
    const dialog = find<HTMLDialogElement>(`[data-ask=${which}]`);
    find('[data-yes]', dialog).onclick = () => dialog.close('yes');
    find('[data-no]', dialog).onclick = () => dialog.close('');
    dialog.onclose = () => done(dialog.returnValue === 'yes');
    dialog.returnValue = '';
    dialog.showModal();
  });
  const leave = async (deleted = false) => {
    await forget(`account:${me!.id}:`).catch(() => { /* the login has ended all the same */ });
    if (deleted) windows.postMessage({ deleted: me!.id });
    // Also after deleting, for editors that were opened before they knew that word.
    windows.postMessage('logout');
    location.assign('/');
  };
  const logOut = async (everywhere: boolean) => {
    wrong.textContent = '';
    const mine = `account:${me!.id}:`, keys = await keysHere().catch(() => []);
    if (keys.some((k) => k.startsWith(`${mine}copy:`) || k.startsWith(`${mine}waits:`)) && !(await ask('logout'))) return;
    const went = await call('/api/my/logout', 'POST', { everywhere });
    if (went === 'done' || (went === 'out' && !everywhere)) await leave();
    else wrong.textContent = went === 'out' ? "You're logged out here already. Your other logins go on. Log in again to end them." : UNREACHED;
  };
  const rename = async () => {
    const dialog = find('[data-ask=name]'), name = find<HTMLInputElement>('input', dialog), yes = find<HTMLButtonElement>('[data-yes]', dialog);
    wrong.textContent = '';
    name.value = me!.name;
    yes.disabled = false;
    name.oninput = () => { yes.disabled = !name.value.trim(); };
    if (!(await ask('name')) || name.value === me!.name) return;
    const went = await call('/api/my/account', 'PATCH', { name: name.value });
    if (went !== 'done') { wrong.textContent = { out: "You're logged out. Log in again, then try once more.", bad: 'This name has nothing in it that can be seen.', failed: UNREACHED }[went]; return; }
    windows.postMessage('person');
    await show();
  };
  const remove = async () => {
    const dialog = find('[data-ask=delete]'), name = find<HTMLInputElement>('input', dialog), yes = find<HTMLButtonElement>('[data-yes]', dialog);
    name.value = '';
    yes.disabled = true;
    name.oninput = () => { yes.disabled = name.value.trim().normalize() !== me!.name.normalize(); };
    if (!(await ask('delete'))) return;
    wrong.textContent = '';
    const went = await call('/api/my/account', 'DELETE', { name: name.value });
    // After a try without an answer, an ended login means that it was done.
    if (went === 'done' || (went === 'out' && tried)) return leave(true);
    tried = went === 'failed';
    wrong.textContent = tried ? "Your account couldn't be deleted whole. Please try again." : "You're logged out, so nothing was deleted. Log in again, then try once more.";
  };

  find('button', again).onclick = () => void show();
  find('[data-do=name]').onclick = () => void rename();
  find('[data-do=logout]').onclick = () => void logOut(false);
  find('[data-do=everywhere]').onclick = () => void logOut(true);
  find('[data-do=delete]').onclick = () => void remove();
  // Back after logging out may bring the page as it was.
  addEventListener('pageshow', (e) => { if (e.persisted) void show(); });
  windows.onmessage = () => void show();
  void show();
}

/** The database in which the editor keeps what it has in this browser; made here the same way if there is none yet. */
const open = () => new Promise<IDBDatabase>((done, failed) => {
  const req = indexedDB.open('map-maker', 1);
  req.onupgradeneeded = () => req.result.createObjectStore('kv');
  req.onsuccess = () => done(req.result);
  req.onerror = () => failed(req.error);
});
async function inStore<T>(mode: IDBTransactionMode, work: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await open();
  try {
    return await new Promise<T>((done, failed) => {
      const tx = db.transaction('kv', mode), req = work(tx.objectStore('kv'));
      tx.oncomplete = () => done(req.result);
      tx.onabort = tx.onerror = () => failed(tx.error);
    });
  } finally {
    db.close();
  }
}
const keysHere = async () => (await inStore('readonly', (s) => s.getAllKeys())).map(String);
/** Clears everything whose name begins so. */
const forget = (start: string) => inStore('readwrite', (s) => s.delete(IDBKeyRange.bound(start, `${start}\uffff`)));
