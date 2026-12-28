// The report form: its words and limits, which functions/api/report.ts checks too, so nothing here needs Node.
import { page } from './layout.mjs';

export const KINDS = { bug: 'Something is broken', idea: 'An idea', other: 'Something else' };
export const SYSTEMS = ['Windows', 'Mac', 'Another'];
/** Characters, and bytes for the picture. Discord takes 4,096 characters, and a link's brackets are taken apart on the way. */
export const LIMITS = { text: 2500, version: 20, contact: 200, picture: 8 * 1024 * 1024 };
export const TOO_LARGE = 'That picture is larger than 8 MB. Please choose a smaller one.';
export const NOT_SENT = "Your report couldn't be sent. Please try again in a few minutes.";

export const renderReport = () => page({
  title: 'Report something - Map Maker',
  description: 'Tell us what is broken in Map Maker, what you miss, or anything else.',
  path: '/report/',
  main: `<div class="column">
<h1>Report something</h1>
<p class="lede">A bug, an idea or anything else we should know. You don't need an account.</p>
<form method="post" action="/api/report" enctype="multipart/form-data" class="report">
<fieldset><legend>What is it?</legend>
${Object.entries(KINDS).map(([id, name], i) => `<label class="pick"><input type="radio" name="kind" value="${id}"${i ? '' : ' checked'}> ${name}</label>`).join('\n')}
</fieldset>
<label for="text">Tell us about it</label>
<p class="note" id="text-help">If something is broken: what you did, what you expected, and what happened instead.</p>
<textarea id="text" name="text" rows="7" maxlength="${LIMITS.text}" aria-describedby="text-help" required></textarea>
<div class="pair">
<div><label for="system">Your system <i>optional</i></label>
<select id="system" name="system"><option value="">Choose</option>${SYSTEMS.map((s) => `<option>${s}</option>`).join('')}</select></div>
<div><label for="version">App version <i>optional</i></label>
<input id="version" name="version" maxlength="${LIMITS.version}" autocomplete="off"></div>
</div>
<label for="picture">Screenshot <i>optional</i></label>
<input id="picture" type="file" name="picture" accept="image/png,image/jpeg,image/webp" aria-describedby="picture-help">
<p class="note" id="picture-help">PNG, JPEG or WebP, up to 8 MB.</p>
<label for="contact">How can we reach you? <i>optional</i></label>
<input id="contact" name="contact" maxlength="${LIMITS.contact}" aria-describedby="contact-help">
<p class="note" id="contact-help">An email address or a Discord name, if you'd like an answer.</p>
<div hidden><label>Leave this empty <input name="website" tabindex="-1" autocomplete="off"></label></div>
<p class="wrong" role="alert"></p>
<button class="btn">Send</button>
<p class="note">Your report goes to a private Discord channel that only the makers of Map Maker read. This site keeps no copy.</p>
</form>
<div class="thanks" hidden>
<h2 tabindex="-1">Thank you, it has arrived</h2>
<p>If you told us how to reach you, we'll write there when we have a question or an answer.</p>
<p><button type="button" class="btn">Report something else</button></p>
</div>
</div>`,
});
