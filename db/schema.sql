-- Accounts of Map Maker and what they keep. Times are milliseconds since 1970.
-- `file` is a name in the bucket, <account>/<random>, new at every write.

CREATE TABLE accounts (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  plan TEXT NOT NULL DEFAULT 'free',
  joined INTEGER NOT NULL,
  seen INTEGER NOT NULL,
  bytes INTEGER NOT NULL DEFAULT 0,
  -- When files without a row were last looked for.
  swept INTEGER NOT NULL DEFAULT 0
) STRICT;

CREATE TABLE logins (
  provider TEXT NOT NULL,
  subject TEXT NOT NULL,
  account TEXT NOT NULL REFERENCES accounts (id) ON DELETE CASCADE,
  PRIMARY KEY (provider, subject)
) STRICT;
CREATE INDEX logins_account ON logins (account);

CREATE TABLE sessions (
  hash TEXT PRIMARY KEY,
  account TEXT NOT NULL REFERENCES accounts (id) ON DELETE CASCADE,
  until INTEGER NOT NULL
) STRICT;
CREATE INDEX sessions_account ON sessions (account);

CREATE TABLE projects (
  account TEXT NOT NULL REFERENCES accounts (id) ON DELETE CASCADE,
  id TEXT NOT NULL,
  name TEXT NOT NULL,
  maps INTEGER NOT NULL,
  size INTEGER NOT NULL,
  uses TEXT NOT NULL,
  revision TEXT NOT NULL,
  file TEXT NOT NULL,
  edited INTEGER NOT NULL,
  deleted INTEGER,
  PRIMARY KEY (account, id)
) STRICT;

CREATE TABLE pictures (
  account TEXT NOT NULL REFERENCES accounts (id) ON DELETE CASCADE,
  hash TEXT NOT NULL,
  size INTEGER NOT NULL,
  type TEXT NOT NULL,
  file TEXT NOT NULL,
  PRIMARY KEY (account, hash)
) STRICT;

CREATE TABLE kept (
  account TEXT NOT NULL REFERENCES accounts (id) ON DELETE CASCADE,
  key TEXT NOT NULL,
  size INTEGER NOT NULL,
  revision TEXT NOT NULL,
  file TEXT NOT NULL,
  edited INTEGER NOT NULL,
  PRIMARY KEY (account, key)
) STRICT;

CREATE TABLE numbers (
  name TEXT PRIMARY KEY,
  value INTEGER NOT NULL,
  at INTEGER NOT NULL
) STRICT;

-- accounts.bytes is always the sum of what the account holds.
CREATE TRIGGER projects_added AFTER INSERT ON projects BEGIN UPDATE accounts SET bytes = bytes + new.size WHERE id = new.account; END;
CREATE TRIGGER projects_sized AFTER UPDATE OF size ON projects BEGIN UPDATE accounts SET bytes = bytes + new.size - old.size WHERE id = new.account; END;
CREATE TRIGGER projects_gone AFTER DELETE ON projects BEGIN UPDATE accounts SET bytes = bytes - old.size WHERE id = old.account; END;
CREATE TRIGGER pictures_added AFTER INSERT ON pictures BEGIN UPDATE accounts SET bytes = bytes + new.size WHERE id = new.account; END;
CREATE TRIGGER pictures_sized AFTER UPDATE OF size ON pictures BEGIN UPDATE accounts SET bytes = bytes + new.size - old.size WHERE id = new.account; END;
CREATE TRIGGER pictures_gone AFTER DELETE ON pictures BEGIN UPDATE accounts SET bytes = bytes - old.size WHERE id = old.account; END;
CREATE TRIGGER kept_added AFTER INSERT ON kept BEGIN UPDATE accounts SET bytes = bytes + new.size WHERE id = new.account; END;
CREATE TRIGGER kept_sized AFTER UPDATE OF size ON kept BEGIN UPDATE accounts SET bytes = bytes + new.size - old.size WHERE id = new.account; END;
CREATE TRIGGER kept_gone AFTER DELETE ON kept BEGIN UPDATE accounts SET bytes = bytes - old.size WHERE id = old.account; END;
