import { useEffect, useState } from 'preact/hooks';
import { plural } from '../../design/html';
import { api } from './api';
import { RentRange } from './ui';

/** What similar homes on EaseMyLease ask. Asks again only when the home changes, not while the rent is typed. */
export function FairRent({ city, bedrooms, locality, furnishing, rent, quiet }: { city?: string; bedrooms?: number | string; locality?: string; furnishing?: string; rent?: number; quiet?: boolean }) {
  const [r, setR] = useState<any>(null);
  useEffect(() => {
    setR(null);
    if (!city?.trim() || bedrooms === '' || bedrooms == null) return;
    let old = false;
    const t = setTimeout(() => {
      const q = new URLSearchParams({ city: city.trim(), bedrooms: String(bedrooms), locality: locality ?? '', furnishing: furnishing ?? '' });
      api('GET', `/api/suggest-rent?${q}`).then((x) => { if (!old) setR(x); }).catch(() => {}); // only a hint: the form works without it
    }, 600);
    return () => { old = true; clearTimeout(t); };
  }, [city, bedrooms, locality, furnishing]);
  if (r?.count > 1) return <RentRange low={r.low} high={r.high} value={rent} source={`From ${plural(r.count, 'home')} on EaseMyLease, live or already rented. Compare with other sites too before you decide.`} />;
  if (quiet) return null;
  return <p class="eml-soft">{r ? 'We do not have enough similar homes here to suggest a rent yet. Look up the same society on 99acres, MagicBricks, NoBroker and Housing.com.' : 'Fill in the city, area and size, and we will compare the rent with similar homes.'}</p>;
}
