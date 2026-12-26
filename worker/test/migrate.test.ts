import { describe, expect, it } from 'vitest';
import { applyMigrations, splitSql } from '../src/services/migrate';
import { E } from './helpers';

declare const __MIGRATIONS__: { name: string; sql: string }[];

const all = async (sql: string) => (await E.DB.prepare(sql).all<any>()).results;

/** The database as it is live before this release: the first migration only, with people, homes, photos and history in it. */
async function oldDatabase() {
  for (const t of ['messages', 'proofs', 'handovers', 'notices', 'police', 'partners', 'move_ticks', 'move_plans', 'map_loads', 'money_marks', 'money_lines', 'papers', 'rental_people', 'rentals', 'details', 'photos', 'audit', 'listings', 'users']) await E.DB.prepare(`DROP TABLE ${t}`).run();
  await E.DB.prepare('DELETE FROM d1_migrations').run();
  await applyMigrations(E.DB, __MIGRATIONS__.filter((m) => m.name === '0001_init.sql'));
  const at = '2026-12-24T10:00:00.000Z';
  const person = E.DB.prepare('INSERT INTO users (id, email, name, role, can_list, disabled, created_at, last_login_at) VALUES (?,?,?,?,?,?,?,?)');
  const home = E.DB.prepare('INSERT INTO listings (id, owner_id, slug, status, city, rent, title, data, private, created_at, updated_at, published_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)');
  const photo = E.DB.prepare("INSERT INTO photos (id, listing_id, position, room, alt, content_type, bytes, created_at) VALUES (?,?,?,'living','Sofa','image/jpeg',20,?)");
  await E.DB.batch([
    person.bind('u-admin', 'boss@example.com', 'Boss', 'admin', 1, 0, at, at),
    person.bind('u-owner', 'owner@example.com', null, 'owner', 1, 0, at, null),
    person.bind('u-new', 'new@example.com', 'New', 'owner', 0, 1, at, at),
    home.bind('h-rented', 'u-admin', 'rented', 'rented', 'Pune', 35000, 'Rented flat', '{"unit":{"bedrooms":2}}', '{"flatNumber":"9"}', at, at, null),
    home.bind('h-live', 'u-owner', 'live', 'published', 'Pune', 30000, 'Live flat', '{}', '{}', at, at, at),
    ...Array.from({ length: 17 }, (_, i) => photo.bind(`p-${i}`, 'h-rented', i, at)),
    photo.bind('p-live', 'h-live', 0, at),
    E.DB.prepare("INSERT INTO audit (at, actor_id, via, action, listing_id) VALUES (?, 'u-admin', 'web', 'create', 'h-rented')").bind(at),
  ]);
}

describe('0002, on a database that has rows', () => {
  it('keeps every person, home, photo and history row, and turns owners into members', async () => {
    await oldDatabase();
    const kept = 'SELECT id, owner_id, slug, status, city, rent, title, data, private, updated_at, published_at FROM listings ORDER BY id';
    const before = { homes: await all(kept), photos: await all('SELECT id, listing_id, position, room, alt FROM photos ORDER BY id'), audit: await all('SELECT * FROM audit') };
    expect(await applyMigrations(E.DB, __MIGRATIONS__)).toEqual(['0002_three_roles.sql', '0003_agreements.sql', '0004_map.sql', '0005_move_in.sql', '0007_deposit.sql', '0008_messages.sql', '0010_two_services.sql', '0011_exit.sql']);

    expect(await all('SELECT id, email, name, role, disabled, created_at, last_login_at FROM users ORDER BY id')).toEqual([
      { id: 'u-admin', email: 'boss@example.com', name: 'Boss', role: 'admin', disabled: 0, created_at: '2026-12-24T10:00:00.000Z', last_login_at: '2026-12-24T10:00:00.000Z' },
      { id: 'u-new', email: 'new@example.com', name: 'New', role: 'member', disabled: 1, created_at: '2026-12-24T10:00:00.000Z', last_login_at: '2026-12-24T10:00:00.000Z' },
      { id: 'u-owner', email: 'owner@example.com', name: null, role: 'member', disabled: 0, created_at: '2026-12-24T10:00:00.000Z', last_login_at: null },
    ]);
    expect({ homes: await all(kept), photos: await all('SELECT id, listing_id, position, room, alt FROM photos ORDER BY id'), audit: await all('SELECT * FROM audit') }).toEqual(before);
    expect(await all('SELECT 1 AS x FROM listings WHERE edit IS NOT NULL OR edit_state IS NOT NULL UNION ALL SELECT 1 FROM photos WHERE pending IS NOT NULL')).toEqual([]);
    expect(await applyMigrations(E.DB, __MIGRATIONS__)).toEqual([]);
  });

  it('allows the three roles only, drops can_list, and still ties homes to people', async () => {
    const add = (id: string, role: string) => E.DB.prepare("INSERT INTO users (id, email, role, created_at) VALUES (?, ?, ?, 'now')").bind(id, `${id}@example.com`, role).run();
    for (const role of ['member', 'broker', 'admin']) await add(`r-${role}`, role);
    await expect(add('r-owner', 'owner')).rejects.toThrow(/CHECK/);
    await E.DB.prepare("INSERT INTO users (id, email, created_at) VALUES ('r-none', 'none@example.com', 'now')").run();
    expect((await all("SELECT role FROM users WHERE id = 'r-none'"))[0].role).toBe('member');
    expect((await all('PRAGMA table_info(users)')).map((c) => c.name)).not.toContain('can_list');
    await expect(E.DB.prepare("INSERT INTO listings (id, owner_id, slug, status, title, created_at, updated_at) VALUES ('x', 'nobody', 'x', 'draft', 'No owner', 'now', 'now')").run()).rejects.toThrow(/FOREIGN KEY/);
    expect(await all('PRAGMA foreign_key_check')).toEqual([]);
  });

  it('0007 keeps every agreement, person, payment and paper that is live, byte for byte', async () => {
    await oldDatabase();
    await applyMigrations(E.DB, __MIGRATIONS__.filter((m) => m.name < '0007'));
    const at = '2026-12-26T20:28:00.000Z';
    await E.DB.batch([
      E.DB.prepare("INSERT INTO rentals (id, listing_id, status, terms, created_at, updated_at, registered_at) VALUES ('r-1', 'h-rented', 'registered', 'sealed-terms-with-payments', ?1, ?1, ?1)").bind(at),
      ...['a', 'b', 'c'].map((x) => E.DB.prepare("INSERT INTO rental_people (rental_id, email, state, created_at) VALUES ('r-1', ?, 'invited', ?)").bind(`${x}@example.com`, at)),
      E.DB.prepare("INSERT INTO papers (id, rental_id, kind, name, bytes, added_by, created_at) VALUES ('p-1', 'r-1', 'agreement', 'Agreement.pdf', 900, 'u-admin', ?)").bind(at),
    ]);
    const live = async () => [await all('SELECT * FROM rentals'), await all('SELECT * FROM rental_people ORDER BY email'), await all('SELECT id, rental_id, kind, name, bytes, added_by, created_at FROM papers')];
    const before = await live();
    await applyMigrations(E.DB, __MIGRATIONS__);
    expect(await live()).toMatchObject(before); // later migrations add columns
    expect(await all('SELECT removed_at, removed_by, why FROM papers')).toEqual([{ removed_at: null, removed_by: null, why: null }]);
    expect(await all('PRAGMA foreign_key_check')).toEqual([]);
  });

  it('is written in statements the Worker can split', () => {
    for (const m of __MIGRATIONS__) for (const s of splitSql(m.sql)) expect(s).toMatch(/^(CREATE|ALTER|UPDATE)\b/);
  });
});
