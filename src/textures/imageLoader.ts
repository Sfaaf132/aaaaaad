export type ImageId =
  | 'maus-cover-complete'
  | 'maus-cover-vol2'
  | 'art-spiegelman'
  | 'cassette-1968'
  | 'sosnowiec-ghetto'
  | 'maus-vladek-tattoo'
  | 'maus-vladek-anja'
  | 'maus-prologue-friends'
  | 'auschwitz-tracks'
  | 'maus-ghetto-raid'
  | 'star-armband'
  | 'maus-timeflies-mask'
  | 'maus-final-tombstone'
  | 'maus-mouse-cat-mask'
  | 'maus-1972-cat-mouse'
  | 'maus-murderer-panel'
  | 'maus-hellplanet-grief'
  | 'colegio-antuquenu'
  | 'paper-cotton'
  | 'paper-kraft';

const FILES: Record<ImageId, string> = {
  'maus-cover-complete': 'maus-cover-complete.jpg',
  'maus-cover-vol2': 'maus-cover-vol2.jpg',
  'art-spiegelman': 'art-spiegelman.jpg',
  'cassette-1968': 'cassette-1968.jpg',
  'sosnowiec-ghetto': 'sosnowiec-ghetto.jpg',
  'maus-vladek-tattoo': 'maus-vladek-tattoo.jpg',
  'maus-vladek-anja': 'maus-vladek-anja.jpg',
  'maus-prologue-friends': 'maus-prologue-friends.png',
  'auschwitz-tracks': 'auschwitz-tracks.jpg',
  'maus-ghetto-raid': 'maus-ghetto-raid.jpg',
  'star-armband': 'star-armband.jpg',
  'maus-timeflies-mask': 'maus-timeflies-mask.png',
  'maus-final-tombstone': 'maus-final-tombstone.png',
  'maus-mouse-cat-mask': 'maus-mouse-cat-mask.png',
  'maus-1972-cat-mouse': 'maus-1972-cat-mouse.jpg',
  'maus-murderer-panel': 'maus-murderer-panel.png',
  'maus-hellplanet-grief': 'maus-hellplanet-grief.png',
  'colegio-antuquenu': 'colegio-antuquenu.png',
  'paper-cotton': '../assets3d/textures/paper/Paper001_1K-JPG_Color.jpg',
  'paper-kraft': '../assets3d/textures/paper/Paper006_1K-JPG_Color.jpg',
};

function loadOne(file: string): Promise<HTMLImageElement> {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.decoding = 'async';
    img.onload = () => resolve(img);
    img.onerror = () => {
      console.warn('[fanzine] no se pudo cargar la imagen', file);
      const blank = new Image();
      resolve(blank);
    };
    img.src = `${import.meta.env.BASE_URL}images/${file}`;
  });
}

export async function loadAllImages(): Promise<Record<ImageId, HTMLImageElement>> {
  const ids = Object.keys(FILES) as ImageId[];
  const imgs = await Promise.all(ids.map((id) => loadOne(FILES[id])));
  const out = {} as Record<ImageId, HTMLImageElement>;
  ids.forEach((id, i) => {
    out[id] = imgs[i];
  });
  return out;
}
