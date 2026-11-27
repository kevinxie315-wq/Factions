(() => {
  const setupTabs = () => {
    const buttons = [...document.querySelectorAll('.primary-tab[data-tab]')];
    const panels = [...document.querySelectorAll('.tab-panel[id]')];
    if (!buttons.length || !panels.length) return;

    const activate = (id) => {
      const target = document.getElementById(`tab-${id}`);
      if (!target) return;
      buttons.forEach((button) => {
        const selected = button.dataset.tab === id;
        button.classList.toggle('active', selected);
        button.setAttribute('aria-selected', String(selected));
        button.tabIndex = selected ? 0 : -1;
      });
      panels.forEach((panel) => panel.classList.toggle('active', panel === target));
      // ResizeObserver in the 3D viewers will pick up the newly visible canvas.
      window.dispatchEvent(new Event('resize'));
    };

    buttons.forEach((button) => {
      button.addEventListener('click', () => activate(button.dataset.tab));
      button.addEventListener('keydown', (event) => {
        const index = buttons.indexOf(button);
        let next = null;
        if (event.key === 'ArrowRight') next = (index + 1) % buttons.length;
        if (event.key === 'ArrowLeft') next = (index - 1 + buttons.length) % buttons.length;
        if (next !== null) {
          event.preventDefault();
          buttons[next].focus();
          activate(buttons[next].dataset.tab);
        }
      });
    });

    // If the visitor opened a section link directly, honor it.
    const hash = window.location.hash.replace(/^#/, '');
    if (['factions', 'jormungandr', 'surtr'].includes(hash)) activate(hash);
    else activate('factions');

    document.querySelectorAll('.vanilla-boss-sprite[data-fallback]').forEach((img) => {
      const useFallback = () => {
        const fallback = img.dataset.fallback;
        if (fallback && img.src !== fallback) {
          img.src = fallback;
          img.dataset.fallback = '';
        }
      };
      img.addEventListener('error', useFallback, { once: true });
      if (img.complete && img.naturalWidth === 0) useFallback();
    });
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', setupTabs, { once: true });
  } else {
    setupTabs();
  }
})();
