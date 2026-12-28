/** Shows a map's picture large over the page, with buttons to the ones beside it. Its card is a link to the picture. */
export function startLargeMap(): void {
  if (!document.querySelector('[data-map]')) return;
  const dialog = document.createElement('dialog');
  dialog.setAttribute('aria-labelledby', 'large-map');
  dialog.innerHTML = `<button type="button" data-do="close">Close</button>
<img alt="">
<div class="caption"><button type="button" data-do="back" aria-label="Previous map">‹</button>
<div aria-live="polite"><h2 id="large-map"></h2><p></p></div>
<button type="button" data-do="on" aria-label="Next map">›</button></div>`;
  document.body.appendChild(dialog);
  const img = dialog.querySelector('img')!, title = dialog.querySelector('h2')!, line = dialog.querySelector('p')!;

  let cards: HTMLAnchorElement[] = [], at = 0;
  const show = (i: number) => {
    at = (i + cards.length) % cards.length;
    const { name = '', line: said = '' } = cards[at].dataset;
    img.src = cards[at].href;
    img.alt = `${name} seen from above`;
    title.textContent = name;
    line.textContent = said;
  };

  document.addEventListener('click', (event) => {
    const card = (event.target as Element).closest<HTMLAnchorElement>('a[data-map]');
    if (!card || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    cards = [...card.parentElement!.querySelectorAll<HTMLAnchorElement>('a[data-map]')].filter((c) => !c.hidden);
    show(cards.indexOf(card));
    dialog.showModal();
    // A step in the history, so that Back closes the map instead of leaving the page.
    history.pushState({ largeMap: true }, '');
  });
  dialog.addEventListener('click', (event) => {
    const what = (event.target as Element).closest<HTMLElement>('[data-do]')?.dataset.do;
    if (what === 'back') show(at - 1);
    else if (what === 'on') show(at + 1);
    else if (what === 'close' || event.target === dialog) dialog.close();
  });
  dialog.addEventListener('keydown', (event) => {
    if (event.key === 'ArrowLeft') show(at - 1);
    if (event.key === 'ArrowRight') show(at + 1);
  });
  dialog.addEventListener('close', () => {
    if (history.state?.largeMap) history.back();
  });
  addEventListener('popstate', () => dialog.close());
  // After a reload the page is back without its large map.
  if (history.state?.largeMap) history.replaceState(null, '');
}
