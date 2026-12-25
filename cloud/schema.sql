-- AleaSpel's cloud (Cloudflare D1). Only the save, the codes and who is friends with whom: no e-mail,
-- no surname, no address. A player who has been away for a year is deleted (src/index.ts, `scheduled`).

CREATE TABLE IF NOT EXISTS player (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  secret TEXT NOT NULL UNIQUE, -- brings the whole game back on another phone
  code TEXT NOT NULL UNIQUE, -- the friend code, may be given to anyone
  device TEXT NOT NULL, -- the phone that saves; another one takes over with the secret
  created INTEGER NOT NULL,
  seen INTEGER NOT NULL,
  off INTEGER NOT NULL DEFAULT 0, -- 1: friends neither see nor reach this player
  day TEXT NOT NULL DEFAULT '', -- the day `asks` counts
  asks INTEGER NOT NULL DEFAULT 0, -- friend codes tried that day
  name TEXT NOT NULL DEFAULT '' -- of the gymnast she plays with, for the friends' list
);
CREATE INDEX IF NOT EXISTS player_device ON player (device);

-- One copy per day, the ten latest days. When she chose the game on another phone, that day has a second
-- one, written as the day before with a time after it.
CREATE TABLE IF NOT EXISTS save (
  player INTEGER NOT NULL,
  day TEXT NOT NULL,
  at INTEGER NOT NULL,
  json TEXT NOT NULL,
  PRIMARY KEY (player, day)
);

-- `a` asked `b`.
CREATE TABLE IF NOT EXISTS friend (
  a INTEGER NOT NULL,
  b INTEGER NOT NULL,
  yes INTEGER NOT NULL DEFAULT 0,
  at INTEGER NOT NULL,
  PRIMARY KEY (a, b)
);
CREATE INDEX IF NOT EXISTS friend_b ON friend (b);

-- `b` said no to `a`, or goodbye: `a` may not ask again for 30 days.
CREATE TABLE IF NOT EXISTS refusal (
  a INTEGER NOT NULL,
  b INTEGER NOT NULL,
  at INTEGER NOT NULL,
  PRIMARY KEY (a, b)
);
CREATE INDEX IF NOT EXISTS refusal_b ON refusal (b);

CREATE TABLE IF NOT EXISTS hello (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  sender INTEGER NOT NULL,
  receiver INTEGER NOT NULL,
  emoji TEXT NOT NULL,
  at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS hello_receiver ON hello (receiver);

-- Every name a player has given a gymnast or a pet, for the daily check. A bad one is shown to others
-- as "Gymnast" or the kind of pet; the player's own phone keeps it.
CREATE TABLE IF NOT EXISTS name (
  player INTEGER NOT NULL,
  name TEXT NOT NULL,
  state TEXT NOT NULL DEFAULT 'new', -- new, ok or bad
  at INTEGER NOT NULL,
  PRIMARY KEY (player, name)
);
CREATE INDEX IF NOT EXISTS name_name ON name (name);
