import { LIMITS, NOT_SENT, SYSTEMS, TOO_LARGE } from '../tools/site/report.mjs';

/** Sends the report without leaving the page, so that nothing written is lost when that fails. */
export function startReport(): void {
  const form = document.querySelector<HTMLFormElement>('form.report');
  if (!form) return;
  fillIn(form);
  const button = form.querySelector('button')!, wrong = form.querySelector<HTMLElement>('.wrong')!, thanks = document.querySelector<HTMLElement>('.thanks')!;
  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    if (button.disabled) return;
    wrong.textContent = '';
    const data = new FormData(form), picture = data.get('picture') as File | string | null;
    if (picture && typeof picture !== 'string' && picture.size > LIMITS.picture) {
      wrong.textContent = TOO_LARGE;
      return;
    }
    button.disabled = true;
    button.textContent = 'Sending…';
    const error = await send(form.action, data);
    button.disabled = false;
    button.textContent = 'Send';
    if (error) {
      wrong.textContent = error;
      return;
    }
    form.reset();
    form.hidden = true;
    thanks.hidden = false;
    thanks.querySelector('h2')!.focus();
  });
  thanks.querySelector('button')!.addEventListener('click', () => {
    thanks.hidden = true;
    form.hidden = false;
    form.querySelector('textarea')!.focus();
  });
}

/** The app's Help menu names its version and system in the address. As the fields' defaults they are there for a second report too. */
function fillIn(form: HTMLFormElement): void {
  const said = new URLSearchParams(location.search), version = said.get('version') ?? '', system = said.get('system') ?? '';
  if (/^\d{1,4}\.\d{1,4}\.\d{1,4}$/.test(version)) form.querySelector<HTMLInputElement>('[name=version]')!.defaultValue = version;
  if (!SYSTEMS.includes(system)) return;
  for (const option of form.querySelectorAll<HTMLOptionElement>('[name=system] option')) option.defaultSelected = option.value === system;
}

/** What went wrong, or null when it has arrived. */
async function send(url: string, body: FormData): Promise<string | null> {
  try {
    const res = await fetch(url, { method: 'POST', body, headers: { Accept: 'application/json' } });
    const said = (await res.json()) as { ok?: boolean; error?: string };
    return res.ok && said.ok ? null : said.error ?? NOT_SENT;
  } catch {
    return NOT_SENT;
  }
}
