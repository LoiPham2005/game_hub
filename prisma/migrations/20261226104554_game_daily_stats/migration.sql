-- CreateTable
CREATE TABLE "game_daily_stats" (
    "day" DATE NOT NULL,
    "game_id" VARCHAR(40) NOT NULL,
    "plays" INTEGER NOT NULL DEFAULT 0,
    "solo_plays" INTEGER NOT NULL DEFAULT 0,
    "abandoned" INTEGER NOT NULL DEFAULT 0,
    "humans" INTEGER NOT NULL DEFAULT 0,
    "seconds" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "game_daily_stats_pkey" PRIMARY KEY ("day","game_id")
);
