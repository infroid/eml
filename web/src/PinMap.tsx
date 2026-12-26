import { useEffect, useRef, useState } from 'preact/hooks';
import { MapOff, newMap, openGoogle } from '../../design/gmaps';
import { ABOUT_M, type Place } from '../../design/html';
import { Button, Choice, Notice } from './ui';

/** Where the map starts for a home that has no place yet. */
const CITY: Record<string, [number, number]> = {
  bengaluru: [12.97, 77.59], mumbai: [19.08, 72.88], pune: [18.55, 73.83], hyderabad: [17.42, 78.45], delhi: [28.63, 77.21], gurugram: [28.46, 77.05],
  noida: [28.57, 77.36], chennai: [13.06, 80.25], kolkata: [22.56, 88.36], ahmedabad: [23.03, 72.56], goa: [15.4, 73.95],
};
const MARKS: [string, string][] = [['gate', 'The gate of a society or building'], ['house', 'A house on its own']];

/** The pin stays in the middle and the map moves under it, so a finger, a mouse and the arrow keys all work. */
function Picker({ start, about, onSet, onClose }: { start: { lat: number; lng: number; zoom: number }; about: boolean; onSet: (at: { lat: number; lng: number }) => void; onClose: () => void }) {
  const box = useRef<HTMLDivElement>(null);
  const [map, setMap] = useState<any>(null);
  const [err, setErr] = useState('');
  const [note, setNote] = useState('');
  const [ring, setRing] = useState(0);
  useEffect(() => {
    let gone = false;
    openGoogle(() => setErr(new MapOff().message)).then((maps) => {
      if (gone) return;
      const m = newMap(maps, box.current!, { landmarks: true, center: { lat: start.lat, lng: start.lng }, zoom: start.zoom, gestureHandling: 'greedy' });
      const size = () => setRing((2 * ABOUT_M) / ((156543.03 * Math.cos((m.getCenter().lat() * Math.PI) / 180)) / 2 ** m.getZoom())); // metres in a pixel at this zoom
      m.addListener('idle', size);
      setMap(m);
    }).catch((e) => setErr(e instanceof MapOff ? e.message : new MapOff().message));
    return () => { gone = true; };
  }, []);
  const here = () => {
    setNote('Looking for you');
    navigator.geolocation.getCurrentPosition(
      (p) => (setNote(''), map.setCenter({ lat: p.coords.latitude, lng: p.coords.longitude }), map.setZoom(about ? 16 : 18)),
      () => setNote('Your phone or browser did not tell us where you are. Move the map instead.'),
      { enableHighAccuracy: true, timeout: 15000 },
    );
  };
  if (err) return <Notice tone="wrong" title={err} action={<Button size="sm" onClick={onClose}>Close</Button>}>You can save the home without it and set the place later.</Notice>;
  return (
    <div class="eml-stack tight">
      <p class="eml-hint">Move the map until the pin stands at {about ? 'the house' : 'the gate'}. Go closer with the plus button.</p>
      <div class="eml-place"><div class="canvas" ref={box} />{about && ring > 0 && <span class="ring" style={{ width: `${ring}px`, height: `${ring}px` }} />}<span class="eml-pin" aria-hidden="true"><button type="button" tabIndex={-1}>Here</button></span></div>
      {note && <p class="eml-hint" role="status">{note}</p>}
      <div class="eml-row"><Button disabled={!map} icon="check" onClick={() => onSet({ lat: map.getCenter().lat(), lng: map.getCenter().lng() })}>Put the pin here</Button><Button variant="plain" disabled={!map} onClick={here}>Go to where I am now</Button><Button variant="plain" onClick={onClose}>Cancel</Button></div>
    </div>
  );
}

/** The place of a home on the map tenants see. Google's map loads only when the owner asks for it. */
export function PinField({ value, city, onValue }: { value: Place | null; city: string; onValue: (p: Place | null) => void }) {
  const [open, setOpen] = useState(false);
  const [about, setAbout] = useState(!!value?.about);
  const [lat, lng] = CITY[city?.trim().toLowerCase()] ?? [21.5, 79];
  const start = value ? { ...value, zoom: value.about ? 16 : 17 } : { lat, lng, zoom: lat === 21.5 ? 5 : 12 };
  const mark = (v: string) => { setAbout(v === 'house'); if (value) onValue({ ...value, about: v === 'house' }); };
  return (
    <div class="eml-stack tight">
      <Choice label="On the map, tenants see" options={MARKS} value={about ? 'house' : 'gate'} onValue={mark} />
      <p class="eml-hint">{about ? `They see an area of about ${ABOUT_M} m, never the house itself.` : 'They see a pin at the gate. Your flat number stays private.'}</p>
      {open ? <Picker start={start} about={about} onSet={(at) => (onValue({ lat: Math.round(at.lat * 1e5) / 1e5, lng: Math.round(at.lng * 1e5) / 1e5, about }), setOpen(false))} onClose={() => setOpen(false)} />
        : <div class="eml-row"><Button icon="map" onClick={() => setOpen(true)}>{value ? 'Move the pin' : 'Set the place on the map'}</Button>{value && <Button variant="plain" onClick={() => onValue(null)}>Take it off the map</Button>}{value && <span class="eml-soft" role="status">The place is set.</span>}</div>}
    </div>
  );
}
