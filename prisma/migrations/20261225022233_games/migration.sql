-- CreateTable
CREATE TABLE "matches" (
    "id" TEXT NOT NULL,
    "game_id" VARCHAR(40) NOT NULL,
    "rated" BOOLEAN NOT NULL DEFAULT false,
    "options" JSONB NOT NULL,
    "started_at" TIMESTAMPTZ(3) NOT NULL,
    "ended_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "matches_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "match_players" (
    "id" TEXT NOT NULL,
    "match_id" TEXT NOT NULL,
    "user_id" TEXT,
    "seat" INTEGER NOT NULL,
    "display_name" VARCHAR(60) NOT NULL,
    "is_bot" BOOLEAN NOT NULL DEFAULT false,
    "place" INTEGER NOT NULL,
    "forfeited" BOOLEAN NOT NULL DEFAULT false,
    "rating_delta" INTEGER,

    CONSTRAINT "match_players_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "player_ratings" (
    "id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "game_id" VARCHAR(40) NOT NULL,
    "rating" INTEGER NOT NULL DEFAULT 1200,
    "played" INTEGER NOT NULL DEFAULT 0,
    "won" INTEGER NOT NULL DEFAULT 0,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "player_ratings_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "matches_game_id_ended_at_idx" ON "matches"("game_id", "ended_at");

-- CreateIndex
CREATE INDEX "match_players_user_id_match_id_idx" ON "match_players"("user_id", "match_id");

-- CreateIndex
CREATE UNIQUE INDEX "match_players_match_id_seat_key" ON "match_players"("match_id", "seat");

-- CreateIndex
CREATE INDEX "player_ratings_game_id_rating_idx" ON "player_ratings"("game_id", "rating" DESC);

-- CreateIndex
CREATE UNIQUE INDEX "player_ratings_user_id_game_id_key" ON "player_ratings"("user_id", "game_id");

-- AddForeignKey
ALTER TABLE "match_players" ADD CONSTRAINT "match_players_match_id_fkey" FOREIGN KEY ("match_id") REFERENCES "matches"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "match_players" ADD CONSTRAINT "match_players_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "player_ratings" ADD CONSTRAINT "player_ratings_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
