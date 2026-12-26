-- Homes on a map. lat and lng are the place anyone may see: for a house on its own that is the middle of an area, never
-- the house (services/map.ts). The place the owner chose is in `data`, like the pin code that fills the third column.
ALTER TABLE listings ADD COLUMN lat REAL;
ALTER TABLE listings ADD COLUMN lng REAL;
ALTER TABLE listings ADD COLUMN pincode TEXT;
UPDATE listings SET pincode = json_extract(data, '$.location.pincode');
UPDATE listings SET edit = json_set(edit, '$.pincode', json_extract(edit, '$.data.location.pincode')) WHERE edit IS NOT NULL;

-- One row a day: how many times Google's map was opened. It stays under Google's free allowance.
CREATE TABLE map_loads (
  day TEXT PRIMARY KEY,
  n   INTEGER NOT NULL
);
