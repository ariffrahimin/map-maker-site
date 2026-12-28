/** A gallery's buttons: each shows one of its groups, and some only one kind of card in it. */
export function startFilters(): void {
  for (const gallery of document.querySelectorAll('[data-filter]')) {
    const buttons = [...gallery.querySelectorAll<HTMLButtonElement>('button[data-show]')];
    for (const button of buttons) {
      button.addEventListener('click', () => {
        const { show, only } = button.dataset;
        for (const b of buttons) b.setAttribute('aria-pressed', String(b === button));
        for (const group of gallery.querySelectorAll<HTMLElement>('[data-group]')) group.toggleAttribute('data-on', group.dataset.group === show);
        for (const card of gallery.querySelectorAll<HTMLElement>('[data-kind]')) card.hidden = only !== undefined && card.dataset.kind !== only;
      });
    }
  }
}
