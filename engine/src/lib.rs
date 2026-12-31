pub mod kernels;

#[cfg_attr(feature = "model_t", path = "generated/model_t.rs")]
#[cfg_attr(any(feature = "model_s", feature = "model_d"), path = "generated/model_s.rs")]
pub mod model;

#[cfg(feature = "model_d")]
mod duo;
#[cfg(feature = "model_d")]
use duo::Duo as Main;
#[cfg(not(feature = "model_d"))]
use Engine as Main;

use kernels as k;
use model::{ARENA_LEN, CACHE_LENS, NCACHE, WEIGHTS};

const FFT: usize = 1024;
const BINS: usize = FFT / 2 + 1;
const HOP: usize = 512;
const SILENCE_PEAK: f32 = 3e-5;
const SILENCE_SAMPLES: usize = 23552;
const MODEL_LEVEL: f32 = 0.1;
const LEVEL_LOW: f32 = 0.035;
const LEVEL_HIGH: f32 = 0.25;
const GAIN_LIMIT: f32 = 150.0;
const GAIN_RISE: f32 = 1.0 + 6.0 * HOP as f32 / 48000.0;
const GAIN_FALL: f32 = 0.6;
const WARMUP_HOPS: f32 = 0.25 * 48000.0 / HOP as f32;
const LEVEL_MEMORY_HOPS: f32 = 1.5 * 48000.0 / HOP as f32;
const MASK_LIMIT: f32 = 2.0;
const GATE_OPEN_DB: f32 = -7.0;
const GATE_RANGE_DB: f32 = 6.0;
const GATE_DEPTH_DB: f32 = 20.0;
const GATE_AVERAGE: f32 = 0.12;
const GATE_RELEASE: f32 = 0.15;

struct Leveler {
    loudness: f32,
    loud_hops: f32,
    gain: f32,
    regaining: bool,
}

impl Leveler {
    fn new() -> Self {
        Leveler { loudness: 0.0, loud_hops: 0.0, gain: 1.0, regaining: false }
    }

    fn next(&mut self, power: f32) -> f32 {
        if power > 16.0 * self.loudness {
            self.loudness = 0.25 * power;
        } else if power > 0.01 * self.loudness {
            self.loud_hops = (self.loud_hops + 1.0).min(LEVEL_MEMORY_HOPS);
            self.loudness += (power - self.loudness) / self.loud_hops;
        } else {
            self.loudness *= 1.0 - 1.0 / LEVEL_MEMORY_HOPS;
        }
        let target = (MODEL_LEVEL / self.loudness.sqrt().max(1e-9)).min(GAIN_LIMIT);
        if self.loud_hops < WARMUP_HOPS {
            self.gain = target;
            return target;
        }
        let seen = MODEL_LEVEL * self.gain / target;
        self.regaining = !(LEVEL_LOW..=LEVEL_HIGH).contains(&seen)
            || self.regaining && !(0.8 * MODEL_LEVEL..=1.25 * MODEL_LEVEL).contains(&seen);
        if self.regaining {
            self.gain = target.clamp(self.gain * GAIN_FALL, self.gain * GAIN_RISE);
        }
        self.gain
    }
}

struct Gate {
    open_db: f32,
    heard: f32,
    kept: f32,
    opening: f32,
}

impl Gate {
    fn new(open_db: f32) -> Self {
        Gate { open_db, heard: 0.0, kept: 0.0, opening: 1.0 }
    }

    fn next(&mut self, heard: f32, kept: f32) -> f32 {
        self.heard += GATE_AVERAGE * (heard - self.heard);
        self.kept += GATE_AVERAGE * (kept - self.kept);
        let ratio_db = 10.0 * (kept / heard).max(self.kept / self.heard).log10();
        let closed = ((self.open_db - ratio_db) / GATE_RANGE_DB).clamp(0.0, 1.0);
        let target = 10f32.powf(-closed * GATE_DEPTH_DB / 20.0);
        self.opening = if target > self.opening { target } else { self.opening + GATE_RELEASE * (target - self.opening) };
        self.opening
    }
}

fn mid_power(input: &[Vec<f32>; 2]) -> f32 {
    let energy: f32 = input[0].iter().zip(&input[1]).map(|(l, r)| 0.25 * (l + r) * (l + r)).sum();
    energy / input[0].len() as f32
}

fn drop_bad_samples(input: &mut [Vec<f32>; 2]) {
    for v in input.iter_mut().flatten() {
        if !v.is_finite() {
            *v = 0.0;
        }
    }
}

fn rms(channels: &[Vec<f32>; 2]) -> f32 {
    let energy: f32 = channels.iter().flatten().map(|v| v * v).sum();
    (energy / (2 * channels[0].len()) as f32).sqrt()
}

struct Silence {
    quiet: usize,
}

impl Silence {
    fn next(&mut self, input: &[Vec<f32>; 2]) -> bool {
        let peak = input.iter().flatten().fold(0.0f32, |m, v| m.max(v.abs()));
        self.quiet = if peak < SILENCE_PEAK { self.quiet.saturating_add(input[0].len()) } else { 0 };
        self.quiet > SILENCE_SAMPLES
    }
}

struct Engine {
    arena: Vec<f32>,
    state: Vec<Vec<f32>>,
    next_state: Vec<Vec<f32>>,
    twiddles: Vec<f32>,
    analysis: Vec<f32>,
    synthesis: Vec<f32>,
    history: [Vec<f32>; 2],
    overlap: [Vec<f32>; 2],
    input: [Vec<f32>; 2],
    output: [Vec<f32>; 2],
    time: Vec<f32>,
    freq: Vec<f32>,
    scratch: Vec<f32>,
    mid: Vec<f32>,
    voice: Vec<f32>,
    levels: [f32; 2],
    silence: Silence,
    leveler: Leveler,
    gate: Option<Gate>,
}

impl Engine {
    const HOP: usize = HOP;
    const DELAY: usize = FFT - HOP;

    fn new() -> Self {
        let tau = core::f64::consts::TAU;
        let hann: Vec<f64> = (0..FFT)
            .map(|i| 0.5 - 0.5 * (tau * i as f64 / FFT as f64).cos())
            .collect();
        let synthesis = (0..FFT)
            .map(|i| {
                let power: f64 = (i % HOP..FFT).step_by(HOP).map(|j| hann[j] * hann[j]).sum();
                (hann[i] / power) as f32
            })
            .collect();
        let twiddles = (0..FFT)
            .flat_map(|i| {
                let angle = -tau * i as f64 / FFT as f64;
                [angle.cos() as f32, angle.sin() as f32]
            })
            .collect();
        let state = || CACHE_LENS.iter().map(|&n| vec![0.0; n]).collect::<Vec<_>>();
        let stereo = |n: usize| [vec![0.0; n], vec![0.0; n]];
        Engine {
            arena: vec![0.0; ARENA_LEN],
            state: state(),
            next_state: state(),
            twiddles,
            analysis: hann.iter().map(|&v| v as f32).collect(),
            synthesis,
            history: stereo(FFT),
            overlap: stereo(FFT),
            input: stereo(HOP),
            output: stereo(HOP),
            time: vec![0.0; 2 * FFT],
            freq: vec![0.0; 2 * FFT],
            scratch: vec![0.0; 2 * FFT],
            mid: vec![0.0; 2 * BINS],
            voice: vec![0.0; 2 * BINS],
            levels: [0.0; 2],
            silence: Silence { quiet: 0 },
            leveler: Leveler::new(),
            gate: Some(Gate::new(GATE_OPEN_DB)),
        }
    }

    fn infer(&mut self) {
        let from: [*const f32; NCACHE] = core::array::from_fn(|i| self.state[i].as_ptr());
        let to: [*mut f32; NCACHE] = core::array::from_fn(|i| self.next_state[i].as_mut_ptr());
        unsafe {
            model::run(
                self.arena.as_mut_ptr(),
                WEIGHTS.0.as_ptr() as *const f32,
                self.mid.as_ptr(),
                self.voice.as_mut_ptr(),
                &from,
                &to,
            );
        }
        core::mem::swap(&mut self.state, &mut self.next_state);
    }

    fn reset(&mut self) {
        for buffer in self.state.iter_mut().chain(&mut self.output).chain(&mut self.overlap).chain(&mut self.history) {
            buffer.fill(0.0);
        }
        self.levels = [0.0; 2];
        self.leveler = Leveler { gain: self.leveler.gain, ..Leveler::new() };
        self.gate = self.gate.take().map(|_| Gate::new(GATE_OPEN_DB));
    }

    fn voice_gate(&mut self) -> f32 {
        let energy = |spectrum: &[f32]| spectrum.iter().map(|v| v * v).sum::<f32>() + 1e-9;
        let (heard, kept) = (energy(&self.mid), energy(&self.voice));
        self.gate.as_mut().map_or(1.0, |gate| gate.next(heard, kept))
    }

    fn process(&mut self, strength: f32) -> bool {
        drop_bad_samples(&mut self.input);
        if self.silence.next(&self.input) {
            self.reset();
            return false;
        }

        for c in 0..2 {
            self.history[c].copy_within(HOP.., 0);
            self.history[c][FFT - HOP..].copy_from_slice(&self.input[c]);
            for i in 0..FFT {
                self.time[2 * i + c] = self.history[c][i] * self.analysis[i];
            }
        }
        self.transform(false);
        let half_gain = 0.5 * self.leveler.next(mid_power(&self.input));

        let z = &self.freq;
        for b in 0..BINS {
            let n = (FFT - b) % FFT;
            let (ar, ai, br, bi) = (z[2 * b], z[2 * b + 1], z[2 * n], z[2 * n + 1]);
            let (lr, li) = (0.5 * (ar + br), 0.5 * (ai - bi));
            let (rr, ri) = (0.5 * (ai + bi), 0.5 * (br - ar));
            self.mid[2 * b] = half_gain * (lr + rr);
            self.mid[2 * b + 1] = half_gain * (li + ri);
        }
        self.infer();
        let wet = strength * self.voice_gate();

        let dry = 1.0 - strength;
        for b in 0..BINS {
            let (mr, mi) = (self.mid[2 * b], self.mid[2 * b + 1]);
            let (yr, yi) = (self.voice[2 * b], self.voice[2 * b + 1]);
            let power = mr * mr + mi * mi + 1e-9;
            let (mut gr, mut gi) = ((yr * mr + yi * mi) / power, (yi * mr - yr * mi) / power);
            let size = (gr * gr + gi * gi).sqrt();
            if size > MASK_LIMIT {
                gr *= MASK_LIMIT / size;
                gi *= MASK_LIMIT / size;
            }
            gr = dry + wet * gr;
            gi *= wet;
            let n = (FFT - b) % FFT;
            let (ar, ai) = (self.freq[2 * b], self.freq[2 * b + 1]);
            let (br, bi) = (self.freq[2 * n], self.freq[2 * n + 1]);
            self.freq[2 * b] = ar * gr - ai * gi;
            self.freq[2 * b + 1] = ar * gi + ai * gr;
            if n != b {
                self.freq[2 * n] = br * gr + bi * gi;
                self.freq[2 * n + 1] = bi * gr - br * gi;
            }
        }
        self.transform(true);

        for c in 0..2 {
            for i in 0..FFT {
                self.overlap[c][i] += self.time[2 * i + c] * self.synthesis[i];
            }
            self.output[c].copy_from_slice(&self.overlap[c][..HOP]);
            self.overlap[c].copy_within(HOP.., 0);
            self.overlap[c][FFT - HOP..].fill(0.0);
        }
        self.levels = [rms(&self.input), rms(&self.output)];
        true
    }

    fn transform(&mut self, inverse: bool) {
        let (from, to) = if inverse {
            (self.freq.as_ptr(), self.time.as_mut_ptr())
        } else {
            (self.time.as_ptr(), self.freq.as_mut_ptr())
        };
        unsafe {
            k::dft(to, from, 1, FFT, 2, inverse, false, self.twiddles.as_ptr(), self.scratch.as_mut_ptr());
        }
    }
}

static mut ENGINE: Option<Main> = None;

#[allow(static_mut_refs)]
fn engine() -> &'static mut Main {
    unsafe { ENGINE.get_or_insert_with(Main::new) }
}

#[no_mangle]
pub extern "C" fn hop() -> usize {
    Main::HOP
}

#[no_mangle]
pub extern "C" fn delay() -> usize {
    Main::DELAY
}

#[no_mangle]
pub extern "C" fn input(channel: usize) -> *mut f32 {
    engine().input[channel & 1].as_mut_ptr()
}

#[no_mangle]
pub extern "C" fn output(channel: usize) -> *const f32 {
    engine().output[channel & 1].as_ptr()
}

#[no_mangle]
pub extern "C" fn level(kind: usize) -> f32 {
    engine().levels[kind & 1]
}

#[no_mangle]
pub extern "C" fn reset() {
    engine().reset()
}

#[no_mangle]
pub extern "C" fn process(strength: f32) -> bool {
    engine().process(strength.clamp(0.0, 1.0))
}
