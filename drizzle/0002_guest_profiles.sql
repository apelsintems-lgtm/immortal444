CREATE TABLE IF NOT EXISTS guest_profiles (
  guest_id INTEGER PRIMARY KEY REFERENCES guests(id) ON DELETE CASCADE,
  default_username TEXT NOT NULL COLLATE NOCASE UNIQUE
    CHECK(length(default_username)=18 AND substr(default_username,1,6)='guest_' AND default_username NOT GLOB '*[^a-z0-9_]*'),
  username TEXT NOT NULL COLLATE NOCASE UNIQUE
    CHECK(length(username) BETWEEN 3 AND 30 AND username NOT GLOB '*[^a-z0-9_]*'),
  display_name TEXT NOT NULL CHECK(length(display_name) BETWEEN 1 AND 32)
);
