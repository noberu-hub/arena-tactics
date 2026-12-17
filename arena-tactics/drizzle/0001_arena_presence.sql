CREATE TABLE arena_presence (
 room_id TEXT NOT NULL,
 client_id TEXT NOT NULL,
 state TEXT NOT NULL,
 updated_at INTEGER NOT NULL,
 PRIMARY KEY(room_id,client_id)
);
--> statement-breakpoint
CREATE INDEX arena_presence_room_time ON arena_presence(room_id,updated_at);
