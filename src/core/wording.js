import { flavourOf } from './flavour.js';

export const DEVICE_WORDS = Object.freeze([
  [/in this browser on this device/g, 'on this device'],
  [/in this browser window/g, 'on this device'],
  [/It is saved by your browser; nothing is sent anywhere\./g, 'You choose where it goes on the Share sheet; it is sent nowhere else.'],
  [/the browser's own voice/g, "the device's own voice"],
  [/reload the page/g, 'close the app and open it again'],
  [/before you close it\./g, 'before you close the app.'],
  [/the computer it/g, 'the device it'],
  [/Update the game on this computer/g, 'Update the app on this device'],
  [/, or the volume keys or speaker icon on a computer/g, ''],
].map(([pattern, words]) => Object.freeze([pattern, words])));

const same = (text) => text;

export function deviceWords(flavour = flavourOf()) {
  if (flavour !== 'app') return same;
  return (text) => DEVICE_WORDS.reduce((out, [pattern, words]) => out.replace(pattern, words), text);
}
