CREATE TABLE profiles(id TEXT PRIMARY KEY, name TEXT NOT NULL, bio TEXT NOT NULL DEFAULT '', avatar TEXT);
--> statement-breakpoint
CREATE TABLE posts(id TEXT PRIMARY KEY, author TEXT NOT NULL REFERENCES profiles(id), caption TEXT NOT NULL, place TEXT NOT NULL, created INTEGER NOT NULL);
--> statement-breakpoint
CREATE INDEX by_time ON posts(created DESC);
--> statement-breakpoint
CREATE TABLE reactions(person TEXT NOT NULL REFERENCES profiles(id), kind TEXT NOT NULL CHECK(kind IN ('like','save','follow')), target TEXT NOT NULL, PRIMARY KEY(person,kind,target));
--> statement-breakpoint
CREATE INDEX by_target ON reactions(target,kind);
--> statement-breakpoint
CREATE TABLE comments(id TEXT PRIMARY KEY, author TEXT NOT NULL REFERENCES profiles(id), post TEXT NOT NULL, body TEXT NOT NULL, created INTEGER NOT NULL);
--> statement-breakpoint
CREATE INDEX discussion ON comments(post,created);
