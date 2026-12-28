/**
 * Tiếng đám đông dựng bằng code: mấy chục giọng lệch nhau đi qua khuôn miệng của từng nguyên âm, thêm tiếng vỗ tay,
 * huýt sáo và độ vang của khán đài. Mỗi loại dựng một lần ngoài luồng chính rồi phát lại.
 */
export type CrowdVoice = "cheer" | "aww" | "ooh" | "applause" | "murmur";

type Curve = readonly (readonly [seconds: number, value: number])[];
/** Ba dải vang làm nên một nguyên âm: tần số Hz và độ to. */
type Vowel = readonly (readonly [hertz: number, level: number])[];

const VOWELS = {
  a: [
    [780, 1],
    [1_250, 0.6],
    [2_700, 0.22],
  ],
  e: [
    [560, 1],
    [1_850, 0.55],
    [2_600, 0.3],
  ],
  o: [
    [470, 1],
    [860, 0.62],
    [2_500, 0.1],
  ],
  u: [
    [340, 1],
    [720, 0.4],
    [2_300, 0.05],
  ],
} as const satisfies Record<string, Vowel>;

type Recipe = {
  length: number;
  voices: number;
  vowels: readonly (keyof typeof VOWELS)[];
  /** Cao độ so với giọng thường của từng người. */
  pitch: Curve;
  loudness: Curve;
  /** Người ta bắt đầu kêu lệch nhau tối đa bao nhiêu giây. */
  scatter: number;
  /** Phần hơi lẫn trong giọng: hò càng to càng nhiều. */
  breath: number;
  claps?: { people: number; from: number; to: number; level: number };
  whistles?: number;
};

const RECIPES: Record<CrowdVoice, Recipe> = {
  cheer: {
    length: 4.2,
    voices: 42,
    vowels: ["e", "a", "a", "e", "u"],
    pitch: [
      [0, 1.15],
      [0.35, 1.75],
      [1.6, 1.6],
      [4.2, 1.2],
    ],
    loudness: [
      [0, 0],
      [0.12, 1],
      [1.5, 0.85],
      [4.2, 0],
    ],
    scatter: 0.4,
    breath: 0.75,
    claps: { people: 34, from: 0.7, to: 4, level: 0.5 },
    whistles: 4,
  },
  aww: {
    length: 2.1,
    voices: 36,
    vowels: ["o", "o", "o", "a"],
    pitch: [
      [0, 1.25],
      [0.28, 1.42],
      [0.8, 1.12],
      [2.1, 0.74],
    ],
    loudness: [
      [0, 0],
      [0.16, 1],
      [0.7, 0.8],
      [2.1, 0],
    ],
    scatter: 0.2,
    breath: 0.4,
  },
  ooh: {
    length: 1.35,
    voices: 32,
    vowels: ["u", "o", "u"],
    pitch: [
      [0, 1.05],
      [0.45, 1.55],
      [1.35, 1.3],
    ],
    loudness: [
      [0, 0],
      [0.22, 1],
      [0.6, 0.75],
      [1.35, 0],
    ],
    scatter: 0.16,
    breath: 0.45,
  },
  applause: {
    length: 3.6,
    voices: 8,
    vowels: ["e", "u"],
    pitch: [
      [0, 1.4],
      [3.6, 1.2],
    ],
    loudness: [
      [0, 0],
      [0.3, 0.35],
      [1.6, 0.15],
      [3.6, 0],
    ],
    scatter: 0.8,
    breath: 0.6,
    claps: { people: 58, from: 0, to: 3.4, level: 1 },
    whistles: 1,
  },
  // Tiếng rì rầm lặp vô tận: đoạn dư cuối được hoà vào đầu để không nghe thấy chỗ nối.
  murmur: {
    length: 7.5,
    voices: 30,
    vowels: ["a", "o", "e", "u"],
    pitch: [
      [0, 1],
      [7.5, 1],
    ],
    loudness: [
      [0, 1],
      [7.5, 1],
    ],
    scatter: 0,
    breath: 0.8,
  },
};

const RATE = 32_000;
const MURMUR_FOLD_S = 1.5;
const between = (low: number, high: number) => low + Math.random() * (high - low);
const pick = <T>(items: readonly T[]): T => items[Math.floor(Math.random() * items.length)]!;

function draw(param: AudioParam, curve: Curve, shift: number, scale: number): void {
  curve.forEach(([at, value], index) => {
    if (index === 0) param.setValueAtTime(value * scale, shift + at);
    else param.linearRampToValueAtTime(value * scale, shift + at);
  });
}

function noiseOf(audio: BaseAudioContext, seconds: number): AudioBuffer {
  const buffer = audio.createBuffer(1, Math.ceil(seconds * audio.sampleRate), audio.sampleRate);
  const samples = buffer.getChannelData(0);
  for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1;
  return buffer;
}

/** Âm vang của khán đài: tiếng dội tắt dần, hai tai khác nhau. */
function hallOf(audio: BaseAudioContext): AudioBuffer {
  const seconds = 1.5;
  const buffer = audio.createBuffer(2, seconds * audio.sampleRate, audio.sampleRate);
  for (const channel of [0, 1]) {
    const samples = buffer.getChannelData(channel);
    let dull = 0;
    for (let i = 0; i < samples.length; i++) {
      const at = i / samples.length;
      // Tiếng dội càng muộn càng đục.
      dull += (Math.random() * 2 - 1 - dull) * (0.75 - at * 0.6);
      samples[i] = dull * (1 - at) ** 3.2;
    }
  }
  return buffer;
}

function addVoice(
  audio: OfflineAudioContext,
  out: AudioNode,
  noise: AudioBuffer,
  recipe: Recipe,
  isMurmur: boolean,
): void {
  const { length, breath } = recipe;
  const isLow = Math.random() < 0.6;
  const base = isLow ? between(115, 185) : between(195, 290);
  const mouth = isLow ? between(0.92, 1.06) : between(1.08, 1.24);
  const shift = Math.random() * recipe.scatter;
  const level = between(0.5, 1);

  const throat = audio.createOscillator();
  throat.type = "sawtooth";
  draw(throat.frequency, recipe.pitch, shift, base);
  // Không ai giữ được giọng thật đều.
  const shake = audio.createOscillator();
  const depth = audio.createGain();
  shake.frequency.value = between(4, 8);
  depth.gain.value = base * between(0.01, 0.04);
  shake.connect(depth).connect(throat.frequency);
  const air = audio.createBufferSource();
  air.buffer = noise;
  air.loop = true;
  const airLevel = audio.createGain();
  airLevel.gain.value = breath * 0.9;

  const loudness = audio.createGain();
  loudness.gain.value = 0;
  if (isMurmur) {
    // Nói chuyện từng tiếng một, ngừng rồi nói tiếp.
    let at = 0;
    while (at < length) {
      const word = between(0.12, 0.32);
      loudness.gain.setTargetAtTime(level * between(0.4, 1), at, 0.04);
      loudness.gain.setTargetAtTime(0.04, at + word, 0.05);
      throat.frequency.setTargetAtTime(base * between(0.82, 1.3), at, 0.06);
      at += word + (Math.random() < 0.2 ? between(0.4, 1.2) : between(0.04, 0.14));
    }
  } else draw(loudness.gain, recipe.loudness, shift, level);

  const side = audio.createStereoPanner();
  side.pan.value = between(-0.9, 0.9);
  for (const [hertz, amount] of VOWELS[pick(recipe.vowels)]) {
    const band = audio.createBiquadFilter();
    const gain = audio.createGain();
    band.type = "bandpass";
    band.frequency.value = hertz * mouth * between(0.95, 1.05);
    band.Q.value = 5;
    gain.gain.value = amount;
    throat.connect(band);
    airLevel.connect(band);
    band.connect(gain).connect(loudness);
  }
  air.connect(airLevel);
  loudness.connect(side).connect(out);
  throat.start();
  shake.start();
  air.start(0, Math.random() * noise.duration);
}

/** Mỗi người một nhịp vỗ, một tiếng tay riêng; vỗ hăng lúc đầu rồi thưa dần. */
function addClaps(
  audio: OfflineAudioContext,
  out: AudioNode,
  { people, from, to, level }: NonNullable<Recipe["claps"]>,
): void {
  const buffer = audio.createBuffer(2, audio.length, audio.sampleRate);
  const ears = [buffer.getChannelData(0), buffer.getChannelData(1)] as const;
  for (let person = 0; person < people; person++) {
    const gap = between(0.17, 0.27);
    const tone = between(0.12, 0.42);
    const pan = Math.random();
    const loud = between(0.25, 1);
    const stop = between(from + (to - from) * 0.45, to);
    for (let at = from + Math.random() * 0.5; at < stop; at += gap * between(0.9, 1.1)) {
      const start = Math.floor(at * audio.sampleRate);
      const size = Math.floor(between(0.012, 0.022) * audio.sampleRate);
      const fade = 1 - (0.6 * (at - from)) / (to - from);
      let slow = 0;
      let fast = 0;
      for (let i = 0; i < size && start + i < buffer.length; i++) {
        const raw = Math.random() * 2 - 1;
        fast += (raw - fast) * Math.min(1, tone * 2.2);
        slow += (raw - slow) * tone * 0.35;
        const value = (fast - slow) * (1 - i / size) ** 2.5 * loud * fade * level;
        ears[0][start + i]! += value * (1 - pan * 0.7);
        ears[1][start + i]! += value * (0.3 + pan * 0.7);
      }
    }
  }
  const source = audio.createBufferSource();
  source.buffer = buffer;
  source.connect(out);
  source.start();
}

function addWhistle(audio: OfflineAudioContext, out: AudioNode, length: number): void {
  const at = between(0.3, length * 0.7);
  const top = between(1_900, 2_700);
  const tone = audio.createOscillator();
  const gain = audio.createGain();
  const side = audio.createStereoPanner();
  side.pan.value = between(-0.8, 0.8);
  tone.frequency.setValueAtTime(top * 0.7, at);
  tone.frequency.linearRampToValueAtTime(top, at + 0.16);
  tone.frequency.setValueAtTime(top * 0.75, at + 0.26);
  tone.frequency.linearRampToValueAtTime(top * 1.1, at + 0.42);
  tone.frequency.linearRampToValueAtTime(top * 0.6, at + 0.75);
  gain.gain.setValueAtTime(0, at);
  gain.gain.linearRampToValueAtTime(0.16, at + 0.04);
  gain.gain.setValueAtTime(0.16, at + 0.18);
  gain.gain.linearRampToValueAtTime(0.02, at + 0.24);
  gain.gain.linearRampToValueAtTime(0.16, at + 0.3);
  gain.gain.linearRampToValueAtTime(0, at + 0.75);
  tone.connect(gain).connect(side).connect(out);
  tone.start(at);
  tone.stop(at + 0.8);
}

/** Đưa mọi loại về cùng độ to để `volume` ở nơi gọi có nghĩa như nhau. */
function level(buffer: AudioBuffer): AudioBuffer {
  const channels = [buffer.getChannelData(0), buffer.getChannelData(1)];
  let peak = 0;
  for (const samples of channels)
    for (const value of samples) peak = Math.max(peak, Math.abs(value));
  for (const samples of channels)
    for (let i = 0; i < samples.length; i++) samples[i]! *= 0.85 / (peak || 1);
  return buffer;
}

function foldLoop(buffer: AudioBuffer): AudioBuffer {
  const fold = Math.floor(MURMUR_FOLD_S * buffer.sampleRate);
  const length = buffer.length - fold;
  const loop = new AudioBuffer({ numberOfChannels: 2, length, sampleRate: buffer.sampleRate });
  for (const channel of [0, 1]) {
    const from = buffer.getChannelData(channel);
    const to = loop.getChannelData(channel);
    to.set(from.subarray(0, length));
    for (let i = 0; i < fold; i++) {
      const at = i / fold;
      to[i] = from[i]! * Math.sqrt(at) + from[length + i]! * Math.sqrt(1 - at);
    }
  }
  return loop;
}

async function render(kind: CrowdVoice): Promise<AudioBuffer> {
  const recipe = RECIPES[kind];
  const isMurmur = kind === "murmur";
  const tail = isMurmur ? 0 : 0.9;
  const audio = new OfflineAudioContext(2, Math.ceil((recipe.length + tail) * RATE), RATE);
  const near = audio.createGain();
  near.gain.value = 0.55;
  const hall = audio.createConvolver();
  hall.buffer = hallOf(audio);
  const far = audio.createGain();
  far.gain.value = 0.75;
  const mix = audio.createGain();
  mix.connect(near).connect(audio.destination);
  mix.connect(hall).connect(far).connect(audio.destination);

  const voices = audio.createGain();
  voices.gain.value = 3 / Math.sqrt(recipe.voices);
  voices.connect(mix);
  const noise = noiseOf(audio, 2);
  for (let i = 0; i < recipe.voices; i++) addVoice(audio, voices, noise, recipe, isMurmur);
  if (recipe.claps) addClaps(audio, mix, recipe.claps);
  for (let i = 0; i < (recipe.whistles ?? 0); i++) addWhistle(audio, mix, recipe.length);

  const buffer = level(await audio.startRendering());
  return isMurmur ? foldLoop(buffer) : buffer;
}

const rendered = new Map<CrowdVoice, Promise<AudioBuffer>>();

export function crowdVoice(kind: CrowdVoice): Promise<AudioBuffer> {
  let buffer = rendered.get(kind);
  if (!buffer) {
    buffer = render(kind);
    rendered.set(kind, buffer);
  }
  return buffer;
}
