// Google's map in the Line-drawn look, for /browse (map.ts) and for the pin in the owner app (web/src/PinMap.tsx).
/** Why there is no map: `full` when the day's map loads are used up. */
export class MapOff extends Error {
  constructor(public full = false) {
    super(full ? 'The map has been opened as often as it may be today. It is back tomorrow.' : 'The map did not load.');
  }
}
let loading: Promise<any> | null = null;

/** Asks our server for the key, which counts the load, and gives back google.maps. `refused` is called if Google turns the key down later. */
export async function openGoogle(refused: () => void): Promise<any> {
  const w = window as any;
  const r = await fetch('/api/map/open', { method: 'POST', headers: { 'X-EML': '1' } }).catch(() => null);
  if (!r?.ok) throw new MapOff(r?.status === 429);
  const { key } = (await r.json()) as { key: string };
  w.gm_authFailure = refused;
  loading ??= new Promise((done, fail) => {
    w.emlMapReady = () => done(w.google.maps);
    const s = document.createElement('script');
    // region=IN draws the borders as Indian law asks for.
    s.src = `https://maps.googleapis.com/maps/api/js?${new URLSearchParams({ key, v: 'quarterly', region: 'IN', language: 'en', loading: 'async', callback: 'emlMapReady' })}`;
    s.async = true;
    s.onerror = () => { loading = null; s.remove(); fail(new MapOff()); };
    document.head.appendChild(s);
  });
  return loading;
}

export const colour = (token: string) => getComputedStyle(document.documentElement).getPropertyValue(token).trim();

/** White paper, thin roads, quiet names. With `landmarks` the names of buildings and societies stay, to find a gate by. */
const look = (landmarks: boolean) => {
  const rule = (featureType: string, elementType: string, ...stylers: object[]) => ({ featureType, elementType, stylers });
  const [paper, wash, line, faint, soft] = ['--paper', '--wash', '--line', '--faint', '--soft'].map(colour);
  return [
    rule('all', 'geometry', { color: paper }),
    rule('all', 'labels.text.fill', { color: soft }),
    rule('all', 'labels.text.stroke', { color: paper }),
    rule('all', 'labels.icon', { visibility: 'off' }),
    rule('administrative', 'geometry.stroke', { color: line }),
    rule('poi', 'labels', { visibility: landmarks ? 'on' : 'off' }),
    rule('poi.park', 'geometry', { color: wash }),
    rule('road', 'geometry.stroke', { color: line }),
    rule('road.arterial', 'geometry.stroke', { color: faint }),
    rule('road.highway', 'geometry.stroke', { color: faint }, { weight: 2 }),
    rule('transit.line', 'geometry', { color: line }),
    rule('water', 'geometry', { color: wash }),
  ];
};

/** A map with nothing on it but the zoom buttons and what Google asks to keep. It follows the evening colours. */
export function newMap(maps: any, box: HTMLElement, o: { landmarks?: boolean } & Record<string, unknown>) {
  const { landmarks = false, ...rest } = o;
  const colours = () => ({ styles: look(landmarks), backgroundColor: colour('--paper') });
  const map = new maps.Map(box, {
    disableDefaultUI: true, zoomControl: true, zoomControlOptions: { position: maps.ControlPosition.RIGHT_TOP }, clickableIcons: false, minZoom: 4, maxZoom: 19, ...colours(), ...rest,
  });
  matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => map.setOptions(colours()));
  return map;
}
