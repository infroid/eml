-- Three roles, and an edit that waits beside the approved version.

-- Roles: member, broker (only a value for now) or admin. Every account may list, so can_list goes.
-- The old CHECK sits on the column, so the column is swapped. The table itself is never dropped: homes point at it.
ALTER TABLE users ADD COLUMN role_next TEXT NOT NULL DEFAULT 'member' CHECK (role_next IN ('member', 'broker', 'admin'));
UPDATE users SET role_next = 'admin' WHERE role = 'admin';
ALTER TABLE users DROP COLUMN role;
ALTER TABLE users RENAME COLUMN role_next TO role;
ALTER TABLE users DROP COLUMN can_list;

-- The columns of an approved listing are what tenants see. The owner's changed version waits in `edit` (JSON, same fields)
-- until an admin approves it. edit_state is set whenever something waits, also when only photos changed.
ALTER TABLE listings ADD COLUMN edit TEXT;
ALTER TABLE listings ADD COLUMN edit_state TEXT CHECK (edit_state IN ('waiting', 'sent_back'));

-- The same for photos: 'add' is not public yet, 'remove' still is. pending_room and pending_alt are changed words.
ALTER TABLE photos ADD COLUMN pending TEXT CHECK (pending IN ('add', 'remove'));
ALTER TABLE photos ADD COLUMN pending_room TEXT;
ALTER TABLE photos ADD COLUMN pending_alt TEXT;
