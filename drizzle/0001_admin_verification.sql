CREATE TABLE admin_checks (
  owner TEXT PRIMARY KEY,
  challenge TEXT NOT NULL,
  digest TEXT,
  issued INTEGER NOT NULL,
  attempts INTEGER NOT NULL,
  verified TEXT,
  expires INTEGER NOT NULL DEFAULT 0
);
