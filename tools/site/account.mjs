// The pages for logging in and for the account. Their words are here, src/login.ts and src/account.ts fill them in.
import { page } from './layout.mjs';

const LOGOS = {
  google: '<svg viewBox="0 0 48 48" width="22" height="22" aria-hidden="true"><path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"/><path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"/><path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"/><path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"/></svg>',
  discord: '<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path fill="#5865F2" d="M20.317 4.3698a19.7913 19.7913 0 00-4.8851-1.5152.0741.0741 0 00-.0785.0371c-.211.3753-.4447.8648-.6083 1.2495-1.8447-.2762-3.68-.2762-5.4868 0-.1636-.3933-.4058-.8742-.6177-1.2495a.077.077 0 00-.0785-.037 19.7363 19.7363 0 00-4.8852 1.515.0699.0699 0 00-.0321.0277C.5334 9.0458-.319 13.5799.0992 18.0578a.0824.0824 0 00.0312.0561c2.0528 1.5076 4.0413 2.4228 5.9929 3.0294a.0777.0777 0 00.0842-.0276c.4616-.6304.8731-1.2952 1.226-1.9942a.076.076 0 00-.0416-.1057c-.6528-.2476-1.2743-.5495-1.8722-.8923a.077.077 0 01-.0076-.1277c.1258-.0943.2517-.1923.3718-.2914a.0743.0743 0 01.0776-.0105c3.9278 1.7933 8.18 1.7933 12.0614 0a.0739.0739 0 01.0785.0095c.1202.099.246.1981.3728.2924a.077.077 0 01-.0066.1276 12.2986 12.2986 0 01-1.873.8914.0766.0766 0 00-.0407.1067c.3604.698.7719 1.3628 1.225 1.9932a.076.076 0 00.0842.0286c1.961-.6067 3.9495-1.5219 6.0023-3.0294a.077.077 0 00.0313-.0552c.5004-5.177-.8382-9.6739-3.5485-13.6604a.061.061 0 00-.0312-.0286zM8.02 15.3312c-1.1825 0-2.1569-1.0857-2.1569-2.419 0-1.3332.9555-2.4189 2.157-2.4189 1.2108 0 2.1757 1.0952 2.1568 2.419 0 1.3332-.9555 2.4189-2.1569 2.4189zm7.9748 0c-1.1825 0-2.1569-1.0857-2.1569-2.419 0-1.3332.9554-2.4189 2.1569-2.4189 1.2108 0 2.1757 1.0952 2.1568 2.419 0 1.3332-.946 2.4189-2.1568 2.4189Z"/></svg>',
};

export const PROVIDERS = { google: 'Google', discord: 'Discord' };

/** What went wrong at logging in, by the word in the address. */
export const PROBLEMS = {
  cancelled: 'You cancelled. Choose a way to log in.',
  stale: 'That took too long, or you began again in another tab. Please try again.',
  provider: "That didn't work on Google's or Discord's side. Please try again in a few minutes.",
  taken: 'That login belongs to another account already, so it was not added.',
  other: 'Another account is open in this browser now, so nothing was added. Log in to yours again, then add it.',
};
/** The same in a window that only adds a login, where there is nothing to choose. */
export const WINDOW_PROBLEMS = {
  ...PROBLEMS,
  cancelled: 'You cancelled, so nothing was added. You can close this window.',
  stale: 'That took too long, or you are logged out. Nothing was added. Close this window and try again.',
};

const way = (id, words, to, style = 'way') => `<a class="${style}" href="/api/login/${id}?to=${to}" data-way>${LOGOS[id]}${words} ${PROVIDERS[id]}</a>`;

export const renderLogin = () => page({
  title: 'Log in - Cartogrim',
  description: 'Log in to Cartogrim with Google or Discord. The first time makes your account.',
  path: '/login/',
  main: `<div class="column login">
<h1>Log in</h1>
<p class="lede">Your maps are kept in your account and open in any browser. The first time makes the account.</p>
<p class="wrong" role="alert"></p>
<p class="ways">${Object.keys(PROVIDERS).map((id) => way(id, 'Continue with', 'editor')).join('\n')}</p>
<p class="note">We get your name from them, and no email address. By going on you agree to the <a href="/terms/">terms</a>; <a href="/privacy/">what we keep about you</a> is a short list.</p>
</div>`,
});

export const renderLoginDone = () => page({
  title: "You're logged in - Cartogrim",
  description: 'You are logged in to Cartogrim.',
  path: '/login/done/',
  main: `<div class="column" data-login-done>
<h1>You're logged in</h1>
<p class="wrong" role="alert"></p>
<p class="lede">You can close this window. Your work goes on in the other one.</p>
</div>`,
});

export const renderAccount = () => page({
  title: 'Your account - Cartogrim',
  description: 'Your Cartogrim account.',
  path: '/account/',
  main: `<div class="column account">
<h1>Your account</h1>
<noscript><p>This page needs JavaScript.</p></noscript>
<p class="wrong" role="alert"></p>
<p data-again hidden><button type="button" class="btn small">Try again</button></p>
<div data-account hidden>
<p class="lede"><span data-used></span></p>
<p><button type="button" class="btn small" data-do="name">Change name…</button></p>
<p class="cta"><a class="btn" href="/editor/">Go to my maps</a></p>
<h2>Ways to log in</h2>
<p>With two of them you can still get in when you lose one.</p>
<ul class="logins">
${Object.entries(PROVIDERS).map(([id, name]) => `<li data-login="${id}">${LOGOS[id]}<span>${name}</span>${way(id, 'Add', 'add', 'quiet').replace(LOGOS[id], '')}</li>`).join('\n')}
</ul>
<h2>Log out</h2>
<p class="cta"><button type="button" class="btn small" data-do="logout">Log out</button> <button type="button" class="plain" data-do="everywhere">Log out everywhere</button></p>
<h2>Delete</h2>
<p>Deletes your projects, pictures, rooms and logins at once and for good. Download copies of what you want to keep first.</p>
<p class="cta"><button type="button" class="plain" data-do="delete">Delete my account…</button></p>
</div>
<dialog class="ask" data-ask="logout" aria-labelledby="ask-logout"><h2 id="ask-logout">Not everything is online</h2><p>Some changes are only in this browser. Log out and lose them?</p>
<p class="cta"><button type="button" class="btn small" data-yes>Log out</button> <button type="button" class="plain" data-no>Cancel</button></p></dialog>
<dialog class="ask" data-ask="name" aria-labelledby="ask-rename"><h2 id="ask-rename">Change name</h2><form method="dialog"><p><label for="ask-new-name">Name</label></p>
<input id="ask-new-name" autocomplete="off" maxlength="200">
<p class="cta"><button type="submit" value="yes" class="btn small" data-yes>Save</button> <button type="button" class="plain" data-no>Cancel</button></p></form></dialog>
<dialog class="ask" data-ask="delete" aria-labelledby="ask-delete"><h2 id="ask-delete">Delete your account?</h2><p><label for="ask-name">To be sure, type your name: <b data-name></b></label></p>
<input id="ask-name" autocomplete="off" maxlength="200">
<p class="cta"><button type="button" class="btn small" data-yes disabled>Delete for good</button> <button type="button" class="plain" data-no>Cancel</button></p></dialog>
</div>`,
});
