CREATE TABLE sessions(id TEXT PRIMARY KEY, data TEXT NOT NULL, state TEXT NOT NULL DEFAULT 'ready', created INTEGER NOT NULL);
--> statement-breakpoint
CREATE TABLE votes(session TEXT, voter TEXT, answers TEXT NOT NULL, PRIMARY KEY(session,voter));
