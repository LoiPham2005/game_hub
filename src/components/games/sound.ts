"use client";

import { useSyncExternalStore } from "react";
import { crowdVoice, type CrowdVoice } from "./crowd-voices";

type Note =
  "place" | "roll" | "kick" | "turn" | "win" | "lose" | "ball" | "rail" | "pocket" | "pop";
type Effect =
  | "howl"
  | "growl"
  | "bite"
  | "bubble"
  | "fire"
  | "gun"
  | "bell"
  | "whoosh"
  | "splat"
  | "thud"
  | "kiss"
  | "raspberry"
  | "explode"
  | "plant"
  | "crash"
  | "shield"
  | "whistle"
  | "beep"
  | "go"
  | "pickup"
  | "coin"
  | "cash"
  | "hammer"
  | "clank"
  | "step"
  | "boost"
  | "charge"
  | "thunder"
  | "cannon"
  | "splash"
  | "boing"
  | "drill"
  | "card"
  | "shuffle"
  | "shout"
  | "wood"
  | "capture"
  | "pencil"
  | "dice"
  | "slap"
  | "gallop"
  | "neigh"
  | "drum"
  | "gong"
  | "rattle"
  | "drop"
  | "firecracker"
  | "shaking"
  | "footstep"
  | "hey"
  | "racketHit"
  | "smashHit"
  | "bootKick"
  | "referee"
  | "fullTime"
  | "netHit"
  | "rifleShot"
  | "smgShot"
  | "shotgunShot"
  | "sniperShot"
  | "rocketShot"
  | "reload"
  | "hitMark"
  | "headshot"
  | "takedown"
  | "ping"
  | "heartbeat"
  | "alarm"
  | "tankShot"
  | "crumble"
  | "horn";
type Crowd = Exclude<CrowdVoice, "murmur">;
type Sound = Note | Effect | Crowd;

/** [tần số Hz, bắt đầu s, dài s] — tổng hợp bằng WebAudio, không cần tệp âm thanh. */
const NOTES: Record<Note, [number, number, number][]> = {
  place: [[320, 0, 0.06]],
  roll: [
    [210, 0, 0.04],
    [260, 0.07, 0.04],
    [190, 0.14, 0.05],
  ],
  kick: [
    [240, 0, 0.08],
    [120, 0.08, 0.16],
  ],
  pop: [
    [420, 0, 0.05],
    [840, 0.04, 0.09],
  ],
  ball: [[1500, 0, 0.03]],
  rail: [[170, 0, 0.06]],
  pocket: [
    [260, 0, 0.07],
    [130, 0.06, 0.12],
  ],
  turn: [
    [660, 0, 0.09],
    [880, 0.1, 0.12],
  ],
  win: [
    [523, 0, 0.12],
    [659, 0.12, 0.12],
    [784, 0.24, 0.12],
    [1047, 0.36, 0.28],
  ],
  lose: [
    [330, 0, 0.18],
    [247, 0.18, 0.3],
  ],
};

/** Một lớp tiếng: âm trượt cao độ (`wave`) hoặc tiếng xì xào qua bộ lọc (`noise`). */
type Layer = {
  source: OscillatorType | "noise";
  /** [giây, Hz] — với tiếng xì xào là tần số bộ lọc. */
  pitch: [number, number][];
  /** [giây, độ to 0..1]; điểm cuối là lúc tắt. */
  loudness: [number, number][];
  /** Rung cao độ: số lần mỗi giây và biên độ Hz. */
  vibrato?: [number, number];
};

/** Tiếng gỗ gõ xuống bàn. */
function knock(start: number, loudness: number, frequency = 240): Layer[] {
  return [
    {
      source: "sine",
      pitch: [
        [start, frequency],
        [start + 0.06, frequency * 0.55],
      ],
      loudness: [
        [start, loudness * 0.7],
        [start + 0.09, 0],
      ],
    },
    {
      source: "noise",
      pitch: [[start, frequency * 6]],
      loudness: [
        [start, loudness * 0.6],
        [start + 0.03, 0],
      ],
    },
  ];
}

/** Một tiếng trống cái. */
function drumbeat(start: number, loudness: number): Layer[] {
  return [
    {
      source: "sine",
      pitch: [
        [start, 150],
        [start + 0.18, 62],
      ],
      loudness: [
        [start, loudness],
        [start + 0.34, 0],
      ],
    },
    {
      source: "noise",
      pitch: [[start, 900]],
      loudness: [
        [start, loudness * 0.5],
        [start + 0.05, 0],
      ],
    },
  ];
}

/** Tiếng súng: tiếng nổ chói, tiếng đanh ở giữa và tiếng trầm dội lại. */
function gunshot(bright: number, loudness: number, length: number, low: number): Layer[] {
  return [
    {
      source: "noise",
      pitch: [
        [0, bright * 2.4],
        [length * 0.3, bright * 0.6],
        [length, 180],
      ],
      loudness: [
        [0, loudness],
        [length * 0.25, loudness * 0.4],
        [length, 0],
      ],
    },
    {
      source: "square",
      pitch: [
        [0, low * 4],
        [0.03, low],
      ],
      loudness: [
        [0, loudness * 0.28],
        [0.045, 0],
      ],
    },
    {
      source: "sine",
      pitch: [
        [0, low * 1.6],
        [length, low * 0.4],
      ],
      loudness: [
        [0, loudness * 0.7],
        [length * 0.9, 0],
      ],
    },
  ];
}

/** Tiếng lách cách của khoá nòng, băng đạn. */
function click(start: number, frequency: number): Layer[] {
  return [
    {
      source: "noise",
      pitch: [[start, frequency * 2]],
      loudness: [
        [start, 0.24],
        [start + 0.03, 0],
      ],
    },
    {
      source: "square",
      pitch: [[start, frequency]],
      loudness: [
        [start, 0.045],
        [start + 0.025, 0],
      ],
    },
  ];
}

/** Còi trọng tài: hai âm sát nhau nghe rung như còi bi. */
function refereeBlast(start: number, length: number): Layer[] {
  return [2350, 2480].map((frequency) => ({
    source: "square" as const,
    pitch: [[start, frequency]] as [number, number][],
    vibrato: [34, 90] as [number, number],
    loudness: [
      [start, 0],
      [start + 0.02, 0.045],
      [start + length, 0.04],
      [start + length + 0.06, 0],
    ] as [number, number][],
  }));
}

const EFFECTS: Record<Effect, Layer[]> = {
  tankShot: gunshot(1500, 0.62, 0.26, 92),
  // Gạch vỡ: một cú nặng rồi mảnh vụn rơi lộp bộp.
  crumble: [
    ...[0, 0.05, 0.11, 0.18].map((start, index): Layer => ({
      source: "noise",
      pitch: [
        [start, 1500 - index * 220],
        [start + 0.07, 380],
      ],
      loudness: [
        [start, 0.42 - index * 0.09],
        [start + 0.08, 0],
      ],
    })),
    {
      source: "sine",
      pitch: [
        [0, 180],
        [0.1, 70],
      ],
      loudness: [
        [0, 0.3],
        [0.12, 0],
      ],
    },
  ],
  // Tù và báo đợt mới.
  horn: [147, 220, 294].map((frequency, index) => ({
    source: "sawtooth",
    pitch: [
      [0, frequency * 0.94],
      [0.14, frequency],
      [0.95, frequency],
      [1.25, frequency * 0.9],
    ],
    loudness: [
      [0, 0],
      [0.12, 0.17 - index * 0.04],
      [0.9, 0.15 - index * 0.04],
      [1.25, 0],
    ],
    vibrato: [5, 2.5],
  })),
  racketHit: [
    {
      source: "triangle",
      pitch: [
        [0, 1250],
        [0.05, 620],
      ],
      loudness: [
        [0, 0.5],
        [0.07, 0],
      ],
    },
    {
      source: "noise",
      pitch: [[0, 2600]],
      loudness: [
        [0, 0.42],
        [0.035, 0],
      ],
    },
  ],
  smashHit: [
    {
      source: "square",
      pitch: [
        [0, 900],
        [0.07, 170],
      ],
      loudness: [
        [0, 0.36],
        [0.1, 0],
      ],
    },
    {
      source: "noise",
      pitch: [
        [0, 3400],
        [0.12, 900],
      ],
      loudness: [
        [0, 0.8],
        [0.03, 0.4],
        [0.16, 0],
      ],
    },
  ],
  bootKick: [
    {
      source: "sine",
      pitch: [
        [0, 190],
        [0.09, 58],
      ],
      loudness: [
        [0, 0.6],
        [0.13, 0],
      ],
    },
    {
      source: "noise",
      pitch: [[0, 1300]],
      loudness: [
        [0, 0.34],
        [0.045, 0],
      ],
    },
  ],
  referee: refereeBlast(0, 0.42),
  fullTime: [...refereeBlast(0, 0.28), ...refereeBlast(0.45, 0.28), ...refereeBlast(0.9, 0.95)],
  netHit: [
    {
      source: "noise",
      pitch: [
        [0, 4200],
        [0.28, 1500],
      ],
      loudness: [
        [0, 0.3],
        [0.32, 0],
      ],
    },
  ],
  drum: [0, 0.36, 0.72, 0.9, 1.08, 1.44].flatMap((start, index) =>
    drumbeat(start, index === 5 ? 0.75 : 0.5),
  ),
  gong: [92, 138, 207, 331].map((frequency, index) => ({
    source: "sine" as const,
    pitch: [
      [0, frequency * 1.03],
      [0.4, frequency],
    ],
    loudness: [
      [0, 0.3 / (index + 1)],
      [0.3, 0.2 / (index + 1)],
      [2.2 - index * 0.35, 0],
    ],
  })),
  // Bóng gỗ lộc cộc trong lồng.
  rattle: Array.from({ length: 14 }, (_, index) => index).flatMap((index) =>
    knock(
      index * 0.085 + (index % 3) * 0.018,
      0.1 + (index % 4) * 0.035,
      420 + ((index * 97) % 260),
    ),
  ),
  drop: [...knock(0, 0.45, 480), ...knock(0.13, 0.28, 520), ...knock(0.21, 0.15, 560)],
  // Ba viên lắc trong bát sứ.
  shaking: Array.from({ length: 26 }, (_, index) => index).flatMap((index) =>
    knock(
      index * 0.095 + (index % 2) * 0.02,
      0.16 + (index % 3) * 0.06,
      760 + ((index * 131) % 420),
    ),
  ),
  firecracker: Array.from({ length: 22 }, (_, index) => {
    const start = index * 0.075 + ((index * 7) % 5) * 0.012;
    return {
      source: "noise" as const,
      pitch: [
        [start, 5200],
        [start + 0.07, 700],
      ] as [number, number][],
      loudness: [
        [start, 0.2 + ((index * 5) % 7) * 0.04],
        [start + 0.075, 0],
      ] as [number, number][],
    };
  }),
  howl: [
    {
      source: "triangle",
      pitch: [
        [0, 260],
        [0.5, 560],
        [1.6, 600],
        [2.8, 330],
      ],
      loudness: [
        [0, 0],
        [0.4, 0.2],
        [1.7, 0.18],
        [2.8, 0],
      ],
      vibrato: [5.5, 9],
    },
    {
      source: "sine",
      pitch: [
        [0.5, 330],
        [1.1, 700],
        [2.2, 740],
        [3.4, 420],
      ],
      loudness: [
        [0.5, 0],
        [1, 0.09],
        [2.3, 0.08],
        [3.4, 0],
      ],
      vibrato: [5, 12],
    },
  ],
  growl: [
    {
      source: "sawtooth",
      pitch: [
        [0, 70],
        [0.8, 95],
        [1.2, 60],
      ],
      loudness: [
        [0, 0],
        [0.3, 0.13],
        [1.2, 0],
      ],
      vibrato: [26, 22],
    },
  ],
  bite: [
    {
      source: "noise",
      pitch: [
        [0, 2600],
        [0.12, 500],
      ],
      loudness: [
        [0, 0.7],
        [0.14, 0],
      ],
    },
    {
      source: "noise",
      pitch: [
        [0.2, 1900],
        [0.4, 300],
      ],
      loudness: [
        [0.2, 0],
        [0.21, 0.6],
        [0.42, 0],
      ],
    },
    {
      source: "sawtooth",
      pitch: [
        [0, 160],
        [0.35, 45],
      ],
      loudness: [
        [0, 0.2],
        [0.4, 0],
      ],
    },
  ],
  bubble: [0, 0.16, 0.3, 0.5].map((start, index) => ({
    source: "sine" as const,
    pitch: [
      [start, 220 + index * 60],
      [start + 0.12, 620 + index * 80],
    ],
    loudness: [
      [start, 0.14],
      [start + 0.13, 0],
    ],
  })),
  fire: [
    {
      source: "noise",
      pitch: [
        [0, 300],
        [0.8, 1100],
        [2.6, 400],
      ],
      loudness: [
        [0, 0],
        [0.5, 0.35],
        [1.8, 0.25],
        [2.6, 0],
      ],
      vibrato: [13, 260],
    },
  ],
  gun: [
    {
      source: "noise",
      pitch: [
        [0, 4000],
        [0.5, 200],
      ],
      loudness: [
        [0, 1],
        [0.08, 0.35],
        [0.6, 0],
      ],
    },
  ],
  bell: [660, 1320, 1980].map((frequency, index) => ({
    source: "sine" as const,
    pitch: [[0, frequency]],
    loudness: [
      [0, 0.12 / (index + 1)],
      [1.1 - index * 0.3, 0],
    ],
  })),
  whoosh: [
    {
      source: "noise",
      pitch: [
        [0, 400],
        [0.35, 1800],
        [0.65, 600],
      ],
      loudness: [
        [0, 0],
        [0.35, 0.22],
        [0.65, 0],
      ],
    },
  ],
  splat: [
    {
      source: "noise",
      pitch: [
        [0, 1500],
        [0.22, 200],
      ],
      loudness: [
        [0, 0.8],
        [0.24, 0],
      ],
    },
    {
      source: "sine",
      pitch: [
        [0, 190],
        [0.2, 55],
      ],
      loudness: [
        [0, 0.25],
        [0.22, 0],
      ],
    },
  ],
  thud: [
    {
      source: "sine",
      pitch: [
        [0, 180],
        [0.2, 60],
      ],
      loudness: [
        [0, 0.4],
        [0.22, 0],
      ],
    },
  ],
  rifleShot: gunshot(2600, 0.5, 0.17, 150),
  smgShot: gunshot(3400, 0.36, 0.11, 190),
  shotgunShot: gunshot(1700, 0.85, 0.36, 95),
  sniperShot: [
    ...gunshot(2100, 0.9, 0.3, 80),
    // Tiếng vọng dài phía sau.
    {
      source: "noise",
      pitch: [
        [0.08, 900],
        [1, 160],
      ],
      loudness: [
        [0.08, 0.2],
        [1.05, 0],
      ],
    },
  ],
  rocketShot: [
    ...gunshot(900, 0.6, 0.2, 110),
    {
      source: "noise",
      pitch: [
        [0, 500],
        [0.15, 2400],
        [0.6, 700],
      ],
      loudness: [
        [0, 0],
        [0.1, 0.34],
        [0.62, 0],
      ],
    },
  ],
  reload: [...click(0, 1500), ...click(0.13, 900), ...click(0.24, 2100)],
  hitMark: [
    {
      source: "square",
      pitch: [
        [0, 1500],
        [0.04, 1100],
      ],
      loudness: [
        [0, 0.085],
        [0.05, 0],
      ],
    },
  ],
  headshot: [1760, 2640].map((frequency, index) => ({
    source: "triangle" as const,
    pitch: [[index * 0.03, frequency]] as [number, number][],
    loudness: [
      [index * 0.03, 0.16],
      [0.32, 0],
    ] as [number, number][],
  })),
  takedown: [392, 587, 784].map((frequency, index) => ({
    source: "triangle" as const,
    pitch: [[index * 0.06, frequency]] as [number, number][],
    loudness: [
      [index * 0.06, 0.17],
      [index * 0.06 + 0.22, 0],
    ] as [number, number][],
  })),
  ping: [
    {
      source: "triangle",
      pitch: [
        [0, 2300],
        [0.09, 1900],
      ],
      loudness: [
        [0, 0.12],
        [0.12, 0],
      ],
    },
  ],
  heartbeat: [0, 0.17].map((start) => ({
    source: "sine" as const,
    pitch: [
      [start, 75],
      [start + 0.1, 45],
    ] as [number, number][],
    loudness: [
      [start, 0.4],
      [start + 0.13, 0],
    ] as [number, number][],
  })),
  alarm: [0, 0.22, 0.44].map((start) => ({
    source: "square" as const,
    pitch: [
      [start, 740],
      [start + 0.16, 990],
    ] as [number, number][],
    loudness: [
      [start, 0.07],
      [start + 0.18, 0],
    ] as [number, number][],
  })),
  footstep: [
    {
      source: "noise",
      pitch: [
        [0, 620],
        [0.07, 260],
      ],
      loudness: [
        [0, 0.34],
        [0.08, 0],
      ],
    },
    {
      source: "sine",
      pitch: [
        [0, 130],
        [0.07, 70],
      ],
      loudness: [
        [0, 0.3],
        [0.09, 0],
      ],
    },
  ],
  hey: [
    {
      source: "sawtooth",
      pitch: [
        [0, 250],
        [0.06, 400],
        [0.22, 300],
      ],
      loudness: [
        [0, 0],
        [0.03, 0.09],
        [0.24, 0],
      ],
      vibrato: [18, 14],
    },
  ],
  kiss: [
    {
      source: "sine",
      pitch: [
        [0, 700],
        [0.09, 1700],
      ],
      loudness: [
        [0, 0.12],
        [0.11, 0],
      ],
    },
    {
      source: "sine",
      pitch: [
        [0.2, 900],
        [0.32, 1500],
      ],
      loudness: [
        [0.2, 0],
        [0.24, 0.1],
        [0.4, 0],
      ],
    },
  ],
  explode: [
    {
      source: "noise",
      pitch: [
        [0, 3200],
        [0.12, 900],
        [0.7, 120],
      ],
      loudness: [
        [0, 0.75],
        [0.1, 0.5],
        [0.75, 0],
      ],
    },
    {
      source: "sine",
      pitch: [
        [0, 150],
        [0.35, 38],
      ],
      loudness: [
        [0, 0.5],
        [0.4, 0],
      ],
    },
  ],
  plant: [
    {
      source: "sine",
      pitch: [
        [0, 300],
        [0.09, 130],
      ],
      loudness: [
        [0, 0.22],
        [0.11, 0],
      ],
    },
  ],
  crash: [
    {
      source: "noise",
      pitch: [
        [0, 700],
        [0.25, 90],
      ],
      loudness: [
        [0, 0.45],
        [0.28, 0],
      ],
    },
  ],
  shield: [
    {
      source: "sine",
      pitch: [
        [0, 1180],
        [0.35, 700],
      ],
      loudness: [
        [0, 0.12],
        [0.4, 0],
      ],
    },
    {
      source: "sine",
      pitch: [
        [0, 1770],
        [0.35, 1060],
      ],
      loudness: [
        [0, 0.1],
        [0.4, 0],
      ],
    },
  ],
  whistle: [
    {
      source: "sine",
      pitch: [
        [0, 1700],
        [0.45, 500],
      ],
      loudness: [
        [0, 0],
        [0.1, 0.06],
        [0.45, 0],
      ],
    },
  ],
  beep: [
    {
      source: "square",
      pitch: [[0, 440]],
      loudness: [
        [0, 0.07],
        [0.16, 0],
      ],
    },
  ],
  go: [
    {
      source: "square",
      pitch: [[0, 880]],
      loudness: [
        [0, 0.09],
        [0.45, 0],
      ],
    },
  ],
  pickup: [
    {
      source: "triangle",
      pitch: [[0, 660]],
      loudness: [
        [0, 0.13],
        [0.12, 0],
      ],
    },
    {
      source: "triangle",
      pitch: [[0.07, 830]],
      loudness: [
        [0.07, 0.13],
        [0.19, 0],
      ],
    },
    {
      source: "triangle",
      pitch: [[0.14, 1050]],
      loudness: [
        [0.14, 0.13],
        [0.26, 0],
      ],
    },
  ],
  coin: [
    {
      source: "sine",
      pitch: [[0, 1320]],
      loudness: [
        [0, 0.1],
        [0.08, 0],
      ],
    },
    {
      source: "sine",
      pitch: [[0.07, 1760]],
      loudness: [
        [0.07, 0.1],
        [0.32, 0],
      ],
    },
  ],
  cash: [
    {
      source: "noise",
      pitch: [
        [0, 5000],
        [0.06, 2500],
      ],
      loudness: [
        [0, 0.22],
        [0.07, 0],
      ],
    },
    {
      source: "triangle",
      pitch: [[0.08, 1568]],
      loudness: [
        [0.08, 0.16],
        [0.5, 0],
      ],
    },
    {
      source: "triangle",
      pitch: [[0.08, 2093]],
      loudness: [
        [0.08, 0.1],
        [0.5, 0],
      ],
    },
  ],
  hammer: [0, 0.18, 0.36].map((start) => ({
    source: "noise" as const,
    pitch: [
      [start, 1700],
      [start + 0.07, 350],
    ],
    loudness: [
      [start, 0.5],
      [start + 0.09, 0],
    ],
  })),
  clank: [
    {
      source: "square",
      pitch: [
        [0, 310],
        [0.4, 290],
      ],
      loudness: [
        [0, 0.12],
        [0.45, 0],
      ],
    },
    {
      source: "noise",
      pitch: [
        [0, 3800],
        [0.3, 700],
      ],
      loudness: [
        [0, 0.5],
        [0.32, 0],
      ],
    },
  ],
  step: [
    {
      source: "sine",
      pitch: [
        [0, 520],
        [0.05, 380],
      ],
      loudness: [
        [0, 0.12],
        [0.06, 0],
      ],
    },
  ],
  boost: [
    {
      source: "noise",
      pitch: [
        [0, 500],
        [0.18, 3600],
        [0.9, 700],
      ],
      loudness: [
        [0, 0],
        [0.07, 0.42],
        [0.9, 0],
      ],
    },
    {
      source: "sawtooth",
      pitch: [
        [0, 110],
        [0.4, 330],
      ],
      loudness: [
        [0, 0.09],
        [0.5, 0],
      ],
    },
  ],
  charge: [
    {
      source: "triangle",
      pitch: [
        [0, 740],
        [0.1, 1480],
      ],
      loudness: [
        [0, 0.12],
        [0.16, 0],
      ],
    },
  ],
  thunder: [
    {
      source: "noise",
      pitch: [
        [0, 6000],
        [0.15, 1400],
        [1.4, 90],
      ],
      loudness: [
        [0, 0.9],
        [0.12, 0.5],
        [1.5, 0],
      ],
    },
  ],
  cannon: [
    {
      source: "noise",
      pitch: [
        [0, 2600],
        [0.12, 500],
        [0.4, 90],
      ],
      loudness: [
        [0, 0.6],
        [0.08, 0.34],
        [0.42, 0],
      ],
    },
    {
      source: "sine",
      pitch: [
        [0, 170],
        [0.22, 46],
      ],
      loudness: [
        [0, 0.5],
        [0.26, 0],
      ],
    },
  ],
  splash: [
    {
      source: "noise",
      pitch: [
        [0, 700],
        [0.1, 3400],
        [0.7, 500],
      ],
      loudness: [
        [0, 0],
        [0.05, 0.4],
        [0.75, 0],
      ],
    },
  ],
  boing: [
    {
      source: "triangle",
      pitch: [
        [0, 190],
        [0.08, 520],
        [0.3, 260],
      ],
      loudness: [
        [0, 0.24],
        [0.32, 0],
      ],
      vibrato: [22, 38],
    },
  ],
  drill: [
    {
      source: "sawtooth",
      pitch: [
        [0, 150],
        [0.35, 240],
      ],
      loudness: [
        [0, 0.12],
        [0.3, 0.1],
        [0.38, 0],
      ],
      vibrato: [46, 60],
    },
  ],
  card: [
    {
      source: "noise",
      pitch: [
        [0, 5200],
        [0.05, 1300],
      ],
      loudness: [
        [0, 0.34],
        [0.07, 0],
      ],
    },
  ],
  shuffle: Array.from({ length: 9 }, (_, index) => ({
    source: "noise" as const,
    pitch: [
      [index * 0.07, 4200],
      [index * 0.07 + 0.05, 1500],
    ],
    loudness: [
      [index * 0.07, 0.22],
      [index * 0.07 + 0.06, 0],
    ],
  })),
  shout: [523, 659, 988].map((frequency, index) => ({
    source: "square" as const,
    pitch: [[index * 0.08, frequency]],
    loudness: [
      [index * 0.08, 0.07],
      [index * 0.08 + (index === 2 ? 0.4 : 0.1), 0],
    ],
  })),
  wood: knock(0, 0.5),
  capture: [...knock(0, 0.5), ...knock(0.07, 0.7)],
  pencil: [0, 0.09].map((start) => ({
    source: "noise" as const,
    pitch: [
      [start, 2600],
      [start + 0.07, 4800],
    ],
    loudness: [
      [start, 0],
      [start + 0.03, 0.2],
      [start + 0.08, 0],
    ],
  })),
  dice: [0, 0.08, 0.15, 0.24, 0.36, 0.52].flatMap((start, index) =>
    knock(start, 0.42 - index * 0.05, 520 - index * 30),
  ),
  slap: [
    {
      source: "noise",
      pitch: [
        [0, 2400],
        [0.09, 500],
      ],
      loudness: [
        [0, 0.6],
        [0.11, 0],
      ],
    },
    ...knock(0, 0.35, 120),
  ],
  gallop: [0, 0.1].flatMap((start) => knock(start, 0.3, 340)),
  neigh: [
    {
      source: "sawtooth",
      pitch: [
        [0, 620],
        [0.12, 1150],
        [0.75, 480],
      ],
      loudness: [
        [0, 0],
        [0.06, 0.1],
        [0.5, 0.07],
        [0.8, 0],
      ],
      vibrato: [15, 130],
    },
  ],
  raspberry: [
    {
      source: "sawtooth",
      pitch: [
        [0, 130],
        [0.6, 85],
      ],
      loudness: [
        [0, 0.14],
        [0.5, 0.1],
        [0.65, 0],
      ],
      vibrato: [30, 40],
    },
  ],
};

const STORAGE_KEY = "game-muted";
const listeners = new Set<() => void>();
let context: AudioContext | null = null;

const isMuted = () => {
  try {
    return localStorage.getItem(STORAGE_KEY) === "1";
  } catch {
    return false;
  }
};

export function setMuted(muted: boolean): void {
  try {
    localStorage.setItem(STORAGE_KEY, muted ? "1" : "0");
  } catch {
    // Trình duyệt chặn lưu trữ: chỉ mất phần nhớ lựa chọn.
  }
  listeners.forEach((listener) => listener());
}

export function useMuted(): boolean {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    isMuted,
    () => false,
  );
}

let noiseBuffer: AudioBuffer | null = null;
function createNoise(audio: AudioContext): AudioBufferSourceNode {
  if (!noiseBuffer) {
    noiseBuffer = audio.createBuffer(1, audio.sampleRate, audio.sampleRate);
    const samples = noiseBuffer.getChannelData(0);
    for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1;
  }
  const source = audio.createBufferSource();
  source.buffer = noiseBuffer;
  source.loop = true;
  return source;
}

function follow(param: AudioParam, points: [number, number][], now: number, scale = 1): void {
  points.forEach(([time, value], index) => {
    if (index === 0) param.setValueAtTime(value * scale, now + time);
    else param.linearRampToValueAtTime(value * scale, now + time);
  });
}

function playLayer(audio: AudioContext, layer: Layer, volume: number, out: AudioNode): void {
  const now = audio.currentTime;
  const start = now + layer.loudness[0]![0];
  const end = now + layer.loudness.at(-1)![0];
  const gain = audio.createGain();
  gain.gain.value = 0;
  follow(gain.gain, layer.loudness, now, volume);
  gain.connect(out);

  let source: OscillatorNode | AudioBufferSourceNode;
  let pitch: AudioParam;
  if (layer.source === "noise") {
    source = createNoise(audio);
    const filter = audio.createBiquadFilter();
    filter.type = "lowpass";
    pitch = filter.frequency;
    source.connect(filter).connect(gain);
  } else {
    const oscillator = audio.createOscillator();
    oscillator.type = layer.source;
    pitch = oscillator.frequency;
    oscillator.connect(gain);
    source = oscillator;
  }
  follow(pitch, layer.pitch, now);
  if (layer.vibrato) {
    const [rate, depth] = layer.vibrato;
    const wobble = audio.createOscillator();
    const amount = audio.createGain();
    wobble.frequency.value = rate;
    amount.gain.value = depth;
    wobble.connect(amount).connect(pitch);
    wobble.start(start);
    wobble.stop(end);
  }
  source.start(start);
  source.stop(end);
}

const CROWD_LEVEL: Record<Crowd, number> = { cheer: 0.75, aww: 0.6, ooh: 0.5, applause: 0.5 };
/** Dựng tiếng hơi lâu thì thôi, reo muộn quá nghe lạc. */
const CROWD_LATE_MS = 700;

/** Dựng sẵn tiếng khán đài lúc vào bàn, để tới lúc cần là phát ngay. */
export function prepareCrowd(): void {
  for (const kind of Object.keys(CROWD_LEVEL) as Crowd[]) void crowdVoice(kind).catch(() => {});
}

async function playCrowd(audio: AudioContext, kind: Crowd, volume: number): Promise<void> {
  const asked = performance.now();
  const buffer = await crowdVoice(kind).catch(() => null);
  if (!buffer || performance.now() - asked > CROWD_LATE_MS) return;
  const source = audio.createBufferSource();
  const gain = audio.createGain();
  source.buffer = buffer;
  // Lệch cao độ một chút để hai lần reo không giống hệt nhau.
  source.playbackRate.value = 0.94 + Math.random() * 0.12;
  gain.gain.value = volume * CROWD_LEVEL[kind];
  source.connect(gain).connect(audio.destination);
  source.start();
}

let limiter: AudioNode | null = null;

/**
 * Nhiều tiếng nổ chồng lên nhau thì tổng vượt ngưỡng loa và bị rè, nên ép phần vượt xuống. Tiếng
 * dưới ngưỡng giữ nguyên: bộ nén của trình duyệt tự nâng âm lượng, `gain` ở đây hạ lại đúng bằng đó.
 */
function effectsOut(audio: AudioContext): AudioNode {
  if (limiter) return limiter;
  limiter = new DynamicsCompressorNode(audio, {
    threshold: -6,
    knee: 0,
    ratio: 20,
    attack: 0.001,
    release: 0.12,
  });
  limiter.connect(new GainNode(audio, { gain: 0.675 })).connect(audio.destination);
  return limiter;
}

/** `volume`: 0 tới 1. `pan` từ -1 (bên trái) tới 1 (bên phải), để nghe ra tiếng tới từ phía nào. */
export function playSound(sound: Sound, volume = 1, pan = 0): void {
  if (isMuted()) return;
  context ??= new AudioContext();
  // Trình duyệt chỉ cho phát sau khi người dùng đã chạm vào trang.
  if (context.state === "suspended") void context.resume();
  if (context.state !== "running") return;

  if (sound in CROWD_LEVEL) {
    void playCrowd(context, sound as Crowd, volume);
    return;
  }
  if (sound in EFFECTS) {
    let out = effectsOut(context);
    if (pan !== 0) {
      out = new StereoPannerNode(context, { pan });
      out.connect(effectsOut(context));
    }
    for (const layer of EFFECTS[sound as Effect]) playLayer(context, layer, volume, out);
    return;
  }
  for (const [frequency, start, length] of NOTES[sound as Note]) {
    const oscillator = context.createOscillator();
    const gain = context.createGain();
    const at = context.currentTime + start;
    oscillator.type = "triangle";
    oscillator.frequency.value = frequency;
    gain.gain.setValueAtTime(0.16 * volume, at);
    gain.gain.exponentialRampToValueAtTime(0.001, at + length);
    oscillator.connect(gain).connect(context.destination);
    oscillator.start(at);
    oscillator.stop(at + length);
  }
}

export type EngineSound = {
  /** Mọi giá trị từ 0 tới 1. */
  set: (state: { volume: number; speed: number; skid: number }) => void;
  stop: () => void;
};

/** Tiếng máy xe chạy liên tục, cao dần theo tốc độ, kèm tiếng lốp rít khi drift. */
export function createEngineSound(): EngineSound {
  let nodes: {
    master: GainNode;
    tones: OscillatorNode[];
    filter: BiquadFilterNode;
    skid: GainNode;
    sources: AudioScheduledSourceNode[];
  } | null = null;

  const start = (audio: AudioContext) => {
    const master = audio.createGain();
    master.gain.value = 0;
    master.connect(audio.destination);
    const filter = audio.createBiquadFilter();
    filter.type = "lowpass";
    filter.connect(master);
    const tones = (["sawtooth", "square"] as const).map((type) => {
      const tone = audio.createOscillator();
      const gain = audio.createGain();
      tone.type = type;
      gain.gain.value = type === "sawtooth" ? 0.6 : 0.3;
      tone.connect(gain).connect(filter);
      return tone;
    });
    const noise = createNoise(audio);
    const band = audio.createBiquadFilter();
    band.type = "bandpass";
    band.frequency.value = 1_900;
    band.Q.value = 5;
    const skid = audio.createGain();
    skid.gain.value = 0;
    noise.connect(band).connect(skid).connect(master);
    const sources = [...tones, noise];
    for (const source of sources) source.start();
    return { master, tones, filter, skid, sources };
  };

  return {
    set({ volume, speed, skid }) {
      context ??= new AudioContext();
      if (context.state !== "running") return;
      nodes ??= start(context);
      const now = context.currentTime;
      const glide = (param: AudioParam, value: number) => param.setTargetAtTime(value, now, 0.06);
      // Giả tiếng sang số: cao độ leo lên rồi tụt lại ở mỗi số.
      const gear = Math.min(3, Math.floor(speed * 4));
      const within = speed * 4 - gear;
      const pitch = 46 + gear * 13 + within * 44;
      glide(nodes.tones[0]!.frequency, pitch);
      glide(nodes.tones[1]!.frequency, pitch * 1.5);
      glide(nodes.filter.frequency, 260 + speed * 900);
      glide(nodes.skid.gain, skid * 1.1);
      glide(nodes.master.gain, isMuted() ? 0 : volume * 0.075);
    },
    stop() {
      if (!nodes) return;
      for (const source of nodes.sources) source.stop();
      nodes.master.disconnect();
      nodes = null;
    },
  };
}

/** Tiếng rì rầm của khán đài, to và sáng dần khi sắp có chuyện. */
export type CrowdSound = { set: (thrill: number) => void; stop: () => void };

export function createCrowdSound(): CrowdSound {
  let nodes: { gain: GainNode; tone: BiquadFilterNode; source: AudioBufferSourceNode } | null =
    null;
  let murmur: AudioBuffer | null = null;
  let isStopped = false;
  prepareCrowd();
  void crowdVoice("murmur").then(
    (buffer) => (murmur = buffer),
    () => {},
  );

  const start = (audio: AudioContext, buffer: AudioBuffer) => {
    const gain = audio.createGain();
    gain.gain.value = 0;
    const tone = audio.createBiquadFilter();
    tone.type = "lowpass";
    tone.frequency.value = 900;
    const source = audio.createBufferSource();
    source.buffer = buffer;
    source.loop = true;
    source.connect(tone).connect(gain).connect(audio.destination);
    source.start();
    return { gain, tone, source };
  };

  return {
    set(thrill) {
      context ??= new AudioContext();
      if (isStopped || !murmur || context.state !== "running") return;
      nodes ??= start(context, murmur);
      const now = context.currentTime;
      nodes.tone.frequency.setTargetAtTime(900 + thrill * 3_200, now, 0.25);
      nodes.source.playbackRate.setTargetAtTime(1 + thrill * 0.14, now, 0.4);
      nodes.gain.gain.setTargetAtTime(isMuted() ? 0 : 0.1 + thrill * 0.3, now, 0.25);
    },
    stop() {
      isStopped = true;
      nodes?.source.stop();
      nodes?.gain.disconnect();
      nodes = null;
    },
  };
}
