use crate::kernels as k;
use crate::{drop_bad_samples, mid_power, rms, Engine, Gate, Leveler, Silence};

#[path = "generated/model_d.rs"]
mod model;

const FFT: usize = 960;
const BINS: usize = FFT / 2 + 1;
const HOP: usize = 480;
const FIRST: usize = 15;
const SECOND: usize = FFT / FIRST;
const LOOKAHEAD: usize = 4;
const GATE_OPEN_DB: f32 = -14.0;
const FRAMES: usize = LOOKAHEAD + 1;
const VOICE_KEPT: usize = LOOKAHEAD * HOP + FFT;
const FIRST_STATE: &[u8] = include_bytes!("generated/state_d.bin");

struct Transform {
    twiddles: Vec<f32>,
    short: Vec<f32>,
    sorted: Vec<f32>,
    columns: Vec<f32>,
    scratch: Vec<f32>,
}

impl Transform {
    fn new() -> Self {
        let circle = |n: usize| {
            (0..n).flat_map(move |i| {
                let angle = -core::f64::consts::TAU * i as f64 / n as f64;
                [angle.cos() as f32, angle.sin() as f32]
            })
        };
        Transform {
            twiddles: circle(FFT).collect(),
            short: circle(SECOND).collect(),
            sorted: vec![0.0; 2 * FFT],
            columns: vec![0.0; 2 * FFT],
            scratch: vec![0.0; 2 * SECOND],
        }
    }

    fn run(&mut self, data: &mut [f32], inverse: bool) {
        let sign = if inverse { -1.0 } else { 1.0 };
        for n in 0..FFT {
            let to = (n % FIRST) * SECOND + n / FIRST;
            self.sorted[2 * to] = data[2 * n];
            self.sorted[2 * to + 1] = sign * data[2 * n + 1];
        }
        unsafe {
            k::dft(
                self.columns.as_mut_ptr(), self.sorted.as_ptr(), FIRST, SECOND, 2, false, false,
                self.short.as_ptr(), self.scratch.as_mut_ptr(),
            );
        }
        let scale = if inverse { 1.0 / FFT as f32 } else { 1.0 };
        for low in 0..SECOND {
            for high in 0..FIRST {
                let bin = low + SECOND * high;
                let (mut re, mut im) = (0.0f32, 0.0f32);
                for n in 0..FIRST {
                    let at = n * bin % FFT;
                    let (wr, wi) = (self.twiddles[2 * at], self.twiddles[2 * at + 1]);
                    let (xr, xi) = (self.columns[2 * (n * SECOND + low)], self.columns[2 * (n * SECOND + low) + 1]);
                    re += xr * wr - xi * wi;
                    im += xr * wi + xi * wr;
                }
                data[2 * bin] = re * scale;
                data[2 * bin + 1] = sign * im * scale;
            }
        }
    }
}

struct Frame {
    stereo: Vec<f32>,
    mid: Vec<f32>,
    gain: f32,
}

pub struct Duo {
    first: Engine,
    pending: Vec<f32>,
    first_voice: Vec<f32>,
    weights: Vec<f32>,
    arena: Vec<f32>,
    state: Vec<f32>,
    next_state: Vec<f32>,
    voice: Vec<f32>,
    transform: Transform,
    window: Vec<f32>,
    history: [Vec<f32>; 2],
    overlap: [Vec<f32>; 2],
    frames: Vec<Frame>,
    work: Vec<f32>,
    pub input: [Vec<f32>; 2],
    pub output: [Vec<f32>; 2],
    pub levels: [f32; 2],
    silence: Silence,
    leveler: Leveler,
    gate: Gate,
}

fn floats(bytes: &[u8]) -> Vec<f32> {
    bytes.chunks_exact(4).map(|b| f32::from_le_bytes([b[0], b[1], b[2], b[3]])).collect()
}

fn half_floats(bytes: &[u8]) -> Vec<f32> {
    let widen = |half: u16| {
        let magnitude = f32::from_bits((half as u32 & 0x7fff) << 13) * f32::from_bits(0x7780_0000);
        if half >> 15 == 1 { -magnitude } else { magnitude }
    };
    bytes.chunks_exact(2).map(|b| widen(u16::from_le_bytes([b[0], b[1]]))).collect()
}

fn power(spectrum: &[f32], bin: usize) -> f32 {
    spectrum[2 * bin] * spectrum[2 * bin] + spectrum[2 * bin + 1] * spectrum[2 * bin + 1]
}

impl Duo {
    pub const HOP: usize = HOP;
    pub const DELAY: usize = LOOKAHEAD * HOP + FFT - HOP;

    pub fn new() -> Self {
        let half_pi = core::f64::consts::FRAC_PI_2;
        let window = (0..FFT)
            .map(|i| {
                let s = (half_pi * (i as f64 + 0.5) / HOP as f64).sin();
                (half_pi * s * s).sin() as f32
            })
            .collect();
        let stereo = |n: usize| [vec![0.0; n], vec![0.0; n]];
        let state = floats(FIRST_STATE);
        Duo {
            first: Engine { gate: None, ..Engine::new() },
            pending: Vec::with_capacity(Engine::HOP),
            first_voice: vec![0.0; VOICE_KEPT],
            weights: half_floats(&model::WEIGHTS.0),
            arena: vec![0.0; model::ARENA_LEN],
            next_state: vec![0.0; state.len()],
            state,
            voice: vec![0.0; 2 * BINS],
            transform: Transform::new(),
            window,
            history: stereo(FFT),
            overlap: stereo(HOP),
            frames: (0..FRAMES)
                .map(|_| Frame { stereo: vec![0.0; 2 * FFT], mid: vec![0.0; 2 * BINS], gain: 1.0 })
                .collect(),
            work: vec![0.0; 2 * FFT],
            input: stereo(HOP),
            output: stereo(HOP),
            levels: [0.0; 2],
            silence: Silence { quiet: 0 },
            leveler: Leveler::new(),
            gate: Gate::new(GATE_OPEN_DB),
        }
    }

    pub fn reset(&mut self) {
        self.first.reset();
        self.pending.clear();
        self.state.copy_from_slice(&floats(FIRST_STATE));
        for buffer in self.history.iter_mut().chain(&mut self.overlap).chain(&mut self.output) {
            buffer.fill(0.0);
        }
        self.first_voice.fill(0.0);
        for frame in &mut self.frames {
            frame.stereo.fill(0.0);
            frame.mid.fill(0.0);
        }
        self.levels = [0.0; 2];
        self.leveler = Leveler { gain: self.leveler.gain, ..Leveler::new() };
        self.gate = Gate::new(GATE_OPEN_DB);
    }

    fn run_first(&mut self) {
        for i in 0..HOP {
            self.pending.push(0.5 * (self.input[0][i] + self.input[1][i]));
            if self.pending.len() < Engine::HOP {
                continue;
            }
            for channel in &mut self.first.input {
                channel.copy_from_slice(&self.pending);
            }
            self.pending.clear();
            self.first.process(1.0);
            self.first_voice.copy_within(Engine::HOP.., 0);
            self.first_voice[VOICE_KEPT - Engine::HOP..].copy_from_slice(&self.first.output[0]);
        }
    }

    fn analyse(&mut self) {
        self.frames.rotate_left(1);
        let gain = self.leveler.next(mid_power(&self.input));
        let frame = &mut self.frames[LOOKAHEAD];
        for c in 0..2 {
            self.history[c].copy_within(HOP.., 0);
            self.history[c][HOP..].copy_from_slice(&self.input[c]);
            for i in 0..FFT {
                frame.stereo[2 * i + c] = self.history[c][i] * self.window[i];
            }
        }
        self.transform.run(&mut frame.stereo, false);
        frame.gain = gain;
        let z = &frame.stereo;
        for b in 0..BINS {
            let n = (FFT - b) % FFT;
            let (ar, ai, br, bi) = (z[2 * b], z[2 * b + 1], z[2 * n], z[2 * n + 1]);
            frame.mid[2 * b] = 0.25 * gain * (ar + br + ai + bi);
            frame.mid[2 * b + 1] = 0.25 * gain * (ai - bi + br - ar);
        }
    }

    fn run_second(&mut self) {
        unsafe {
            model::run(
                self.arena.as_mut_ptr(),
                self.weights.as_ptr(),
                self.frames[LOOKAHEAD].mid.as_ptr(),
                self.voice.as_mut_ptr(),
                &[self.state.as_ptr()],
                &[self.next_state.as_mut_ptr()],
            );
        }
        core::mem::swap(&mut self.state, &mut self.next_state);
    }

    fn spectrum_of_first(&mut self) {
        let ahead = LOOKAHEAD * HOP - Engine::DELAY - self.pending.len();
        let end = VOICE_KEPT - ahead;
        let source = &self.first_voice[end - FFT..end];
        for i in 0..FFT {
            self.work[2 * i] = source[i] * self.window[i] * self.frames[0].gain;
            self.work[2 * i + 1] = 0.0;
        }
        self.transform.run(&mut self.work, false);
    }

    pub fn process(&mut self, strength: f32) -> bool {
        drop_bad_samples(&mut self.input);
        if self.silence.next(&self.input) {
            self.reset();
            return false;
        }
        self.run_first();
        self.analyse();
        self.run_second();
        self.spectrum_of_first();

        let frame = &mut self.frames[0];
        let (mut heard, mut kept) = (1e-9, 1e-9);
        for b in 0..BINS {
            let whole = power(&frame.mid, b);
            let share = (power(&self.voice, b).max(power(&self.work, b)) / (whole + 1e-9)).min(1.0);
            heard += whole;
            kept += share * whole;
            self.voice[b] = share.sqrt();
        }
        let wet = strength * self.gate.next(heard, kept);
        for b in 0..BINS {
            let gain = 1.0 - strength + wet * self.voice[b];
            for bin in [b, (FFT - b) % FFT] {
                self.work[2 * bin] = frame.stereo[2 * bin] * gain;
                self.work[2 * bin + 1] = frame.stereo[2 * bin + 1] * gain;
            }
        }
        self.transform.run(&mut self.work, true);
        for c in 0..2 {
            for i in 0..HOP {
                self.output[c][i] = self.overlap[c][i] + self.work[2 * i + c] * self.window[i];
                self.overlap[c][i] = self.work[2 * (HOP + i) + c] * self.window[HOP + i];
            }
        }
        self.levels = [rms(&self.input), rms(&self.output)];
        true
    }
}
