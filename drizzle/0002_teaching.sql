CREATE TABLE surveys (id TEXT PRIMARY KEY, data TEXT NOT NULL);
--> statement-breakpoint
CREATE TABLE audiences (id TEXT PRIMARY KEY, name TEXT NOT NULL, day TEXT NOT NULL, practice INTEGER NOT NULL, created INTEGER NOT NULL, ended INTEGER);
--> statement-breakpoint
CREATE UNIQUE INDEX single_audience ON audiences((1)) WHERE ended IS NULL;
--> statement-breakpoint
ALTER TABLE sessions ADD COLUMN audience TEXT;
--> statement-breakpoint
ALTER TABLE sessions ADD COLUMN survey TEXT;
--> statement-breakpoint
CREATE UNIQUE INDEX audience_chapter ON sessions(audience,survey);
