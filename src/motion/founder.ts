import { ride } from './ride';

void ride({
  tune: { root: 220, beat: 0.42, wave: 'sine', density: 0.4 },
  async load(canvas, tier) {
    const { Stage } = await import('@/gl/book/Stage');
    // The label on the cover is painted with the page's own typeface.
    await Promise.race([
      document.fonts.load("760 100px 'Besley Variable'"),
      new Promise((done) => setTimeout(done, 1500)),
    ]);
    const stage = new Stage(canvas, canvas.dataset.name!, tier === 'low');
    stage.warm();
    return stage;
  },
});
