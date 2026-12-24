(() => {
  const $ = (id) => document.getElementById(id);
  const audio = $('demo-audio');
  const button = $('demo-play');
  const status = $('demo-status');
  const slider = $('demo-strength');
  const paper = $('demo-paper');
  let cleaner = null;
  let context = null;

  const thumb = () => (innerWidth > 800 ? 128 : 92);
  function paint() {
    const value = slider.value / 100;
    paper.style.setProperty('--wiped', `calc(${value * 100}% + ${(0.5 - value) * thumb()}px)`);
    if (context) status.textContent = status.dataset.text.replace('{}', slider.value);
  }

  async function prepare() {
    context = new AudioContext({ sampleRate: 48000 });
    cleaner = new UnscoreCleaner(context);
    context.createMediaElementSource(audio).connect(cleaner.input);
    cleaner.output.connect(context.destination);
    await context.resume();
    await cleaner.apply({ enabled: true, strength: slider.value / 100 });
  }

  function follow() {
    if (audio.paused) return;
    paper.style.setProperty('--at', `${((audio.currentTime / audio.duration) * 100 || 0).toFixed(2)}%`);
    requestAnimationFrame(follow);
  }

  button.addEventListener('click', async () => {
    if (!audio.paused) return audio.pause();
    try {
      if (!context) await prepare();
      await audio.play();
      paint();
    } catch {
      status.textContent = status.dataset.failed;
    }
  });
  audio.addEventListener('play', () => {
    button.textContent = button.dataset.stop;
    follow();
  });
  audio.addEventListener('pause', () => (button.textContent = button.dataset.play));
  slider.addEventListener('input', () => {
    paint();
    cleaner?.apply({ strength: slider.value / 100 });
  });
  addEventListener('resize', paint);
  paint();
})();
