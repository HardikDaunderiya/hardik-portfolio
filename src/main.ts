import './style.css';
import { startScroll } from './ui/scroll';
import { sound } from './ui/sound';
import { byId } from './util';

const EMAIL = byId('email').textContent!;

byId('copy').addEventListener('click', async () => {
  try {
    await navigator.clipboard.writeText(EMAIL);
    byId('copy').textContent = 'Email copied';
  } catch {
    byId('copy').textContent = 'Select the address above';
  }
});

byId('sound').addEventListener('click', () => {
  const on = sound.toggle();
  byId('sound').textContent = on ? 'Sound on' : 'Sound off';
  byId('sound').setAttribute('aria-pressed', String(on));
});

startScroll();

// The text is readable straight away. The 3D core loads after it, and the page still works without it.
import('./core')
  .then(({ startCore }) => startCore())
  .catch((error) => {
    console.warn('The 3D core could not start:', error);
    ['scene', 'suit', 'hold'].forEach((id) => byId(id)?.remove());
  });
