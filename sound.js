// NES Donkey Kong - Sound Effects (Web Audio API)
// Mimics NES APU square wave and noise channels

const AudioCtx = window.AudioContext || window.webkitAudioContext;
let audioCtx = null;
let soundEnabled = true;

function initAudio() {
  if (!audioCtx) {
    audioCtx = new AudioCtx();
  }
  if (audioCtx.state === 'suspended') {
    audioCtx.resume();
  }
}

function playTone(freq, duration, type = 'square', volume = 0.08) {
  if (!audioCtx || !soundEnabled) return;
  const osc = audioCtx.createOscillator();
  const gain = audioCtx.createGain();
  osc.type = type;
  osc.frequency.value = freq;
  gain.gain.setValueAtTime(volume, audioCtx.currentTime);
  gain.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + duration);
  osc.connect(gain);
  gain.connect(audioCtx.destination);
  osc.start();
  osc.stop(audioCtx.currentTime + duration);
}

function playNoise(duration, volume = 0.05) {
  if (!audioCtx || !soundEnabled) return;
  const bufferSize = audioCtx.sampleRate * duration;
  const buffer = audioCtx.createBuffer(1, bufferSize, audioCtx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < bufferSize; i++) {
    data[i] = Math.random() * 2 - 1;
  }
  const source = audioCtx.createBufferSource();
  const gain = audioCtx.createGain();
  source.buffer = buffer;
  gain.gain.setValueAtTime(volume, audioCtx.currentTime);
  gain.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + duration);
  source.connect(gain);
  gain.connect(audioCtx.destination);
  source.start();
}

// Sound effects
const SFX = {
  jump() {
    playTone(200, 0.05);
    setTimeout(() => playTone(300, 0.05), 30);
    setTimeout(() => playTone(400, 0.08), 60);
  },

  walk() {
    playTone(100, 0.03, 'square', 0.03);
  },

  climb() {
    playTone(150, 0.04, 'square', 0.04);
  },

  barrelRoll() {
    playTone(80, 0.06, 'triangle', 0.03);
  },

  death() {
    const notes = [440, 392, 349, 330, 294, 262, 233, 220];
    notes.forEach((freq, i) => {
      setTimeout(() => playTone(freq, 0.12, 'square', 0.1), i * 100);
    });
  },

  score() {
    playTone(523, 0.06);
    setTimeout(() => playTone(659, 0.06), 50);
    setTimeout(() => playTone(784, 0.08), 100);
  },

  hammer() {
    playTone(600, 0.03, 'square', 0.06);
    setTimeout(() => playTone(800, 0.03, 'square', 0.06), 30);
  },

  hammerSmash() {
    playNoise(0.1, 0.1);
    playTone(200, 0.08, 'square', 0.08);
  },

  win() {
    const melody = [523, 587, 659, 784, 659, 784, 1047];
    melody.forEach((freq, i) => {
      setTimeout(() => playTone(freq, 0.15, 'square', 0.1), i * 150);
    });
  },

  gameOver() {
    const notes = [262, 247, 220, 196, 175, 165, 147, 131];
    notes.forEach((freq, i) => {
      setTimeout(() => playTone(freq, 0.2, 'square', 0.08), i * 180);
    });
  },

  start() {
    // Classic DK intro jingle approximation
    const melody = [
      [330, 0.1], [330, 0.1], [330, 0.1], [262, 0.1], [330, 0.1], [392, 0.2],
    ];
    let t = 0;
    melody.forEach(([freq, dur]) => {
      setTimeout(() => playTone(freq, dur, 'square', 0.1), t);
      t += dur * 1000 + 30;
    });
  },

  barrelThrow() {
    playTone(120, 0.1, 'triangle', 0.06);
    setTimeout(() => playTone(80, 0.1, 'triangle', 0.06), 80);
  },

  bonusTick() {
    playTone(880, 0.03, 'square', 0.04);
  },
};
