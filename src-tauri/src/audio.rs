//! Захват системного звука (WASAPI loopback) и грубый анализ: громкость и энергия
//! трёх полос спектра. Результат раз в ~30 мс уходит во фронтенд событием `audio-frame`.
//!
//! cpal на WASAPI сам включает loopback, если открыть входной поток на устройстве вывода.
//! Права администратора не нужны.

use std::collections::VecDeque;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, Mutex};
use std::thread;
use std::time::{Duration, Instant};

use cpal::traits::{DeviceTrait, HostTrait, StreamTrait};
use cpal::{ErrorKind, FromSample, SampleFormat, SizedSample, StreamConfig};
use rustfft::num_complex::Complex;
use rustfft::FftPlanner;
use serde::Serialize;
use tauri::{AppHandle, Emitter};

const FFT_SIZE: usize = 2048;
const FRAME_INTERVAL: Duration = Duration::from_millis(30);
const DEVICE_CHECK_INTERVAL: Duration = Duration::from_secs(2);
const RETRY_DELAY: Duration = Duration::from_secs(3);
/// Сколько секунд звука держим в буфере, если анализ отстаёт.
const MAX_BUFFER_SECONDS: usize = 1;

#[derive(Clone, Copy, Serialize, Default)]
struct AudioFrame {
    rms: f32,
    bass: f32,
    mid: f32,
    treble: f32,
}

type Error = Box<dyn std::error::Error + Send + Sync>;

pub fn start(app: AppHandle, enabled: Arc<AtomicBool>) {
    thread::Builder::new()
        .name("audio-loopback".into())
        .spawn(move || loop {
            if let Err(e) = run(&app, &enabled) {
                eprintln!("[audio] {e}; повтор через {}с", RETRY_DELAY.as_secs());
            }
            thread::sleep(RETRY_DELAY);
        })
        .expect("не удалось запустить поток захвата звука");
}

/// Один «сеанс» захвата: работает, пока не сменится устройство вывода по умолчанию
/// или поток не упадёт. Внешний цикл перезапускает его.
fn run(app: &AppHandle, enabled: &AtomicBool) -> Result<(), Error> {
    let host = cpal::default_host();
    let device = host.default_output_device().ok_or("нет устройства вывода")?;
    let device_id = device.id().ok();
    let supported = device.default_output_config()?;
    let sample_rate = supported.sample_rate() as f32;
    let format = supported.sample_format();
    let config: StreamConfig = supported.config();

    let buffer = Arc::new(Mutex::new(VecDeque::<f32>::with_capacity(FFT_SIZE * 4)));
    let failed = Arc::new(AtomicBool::new(false));
    let max_len = sample_rate as usize * MAX_BUFFER_SECONDS;

    let stream = match format {
        SampleFormat::F32 => build::<f32>(&device, config, &buffer, &failed, max_len)?,
        SampleFormat::I16 => build::<i16>(&device, config, &buffer, &failed, max_len)?,
        SampleFormat::I32 => build::<i32>(&device, config, &buffer, &failed, max_len)?,
        SampleFormat::U16 => build::<u16>(&device, config, &buffer, &failed, max_len)?,
        SampleFormat::F64 => build::<f64>(&device, config, &buffer, &failed, max_len)?,
        other => return Err(format!("неподдерживаемый формат сэмплов: {other:?}").into()),
    };
    stream.play()?;
    eprintln!("[audio] захват: {device} ({sample_rate} Гц, {format:?})");

    let fft = FftPlanner::<f32>::new().plan_fft_forward(FFT_SIZE);
    let window: Vec<f32> = (0..FFT_SIZE)
        .map(|i| 0.5 - 0.5 * (std::f32::consts::TAU * i as f32 / (FFT_SIZE - 1) as f32).cos())
        .collect();
    let mut history: VecDeque<f32> = VecDeque::from(vec![0.0; FFT_SIZE]);
    let mut spectrum = vec![Complex::new(0.0f32, 0.0); FFT_SIZE];
    let bin = |hz: f32| ((hz * FFT_SIZE as f32 / sample_rate).round() as usize).clamp(1, FFT_SIZE / 2);
    let bands = [(bin(20.0), bin(150.0)), (bin(150.0), bin(2000.0)), (bin(2000.0), bin(8000.0))];

    let mut last_device_check = Instant::now();
    loop {
        thread::sleep(FRAME_INTERVAL);
        if failed.load(Ordering::Relaxed) {
            return Err("поток захвата остановился".into());
        }
        if last_device_check.elapsed() > DEVICE_CHECK_INTERVAL {
            last_device_check = Instant::now();
            let current = host.default_output_device().and_then(|d| d.id().ok());
            if current != device_id {
                eprintln!("[audio] устройство вывода сменилось, переподключаюсь");
                return Ok(());
            }
        }

        let fresh: Vec<f32> = buffer.lock().map(|mut b| b.drain(..).collect()).unwrap_or_default();
        if !enabled.load(Ordering::Relaxed) {
            continue;
        }

        // Если ничего не играет, WASAPI loopback присылает пустоту: это тишина.
        let frame = if fresh.is_empty() {
            history.iter_mut().for_each(|s| *s = 0.0);
            AudioFrame::default()
        } else {
            for &s in &fresh {
                history.push_back(s);
            }
            while history.len() > FFT_SIZE {
                history.pop_front();
            }
            let rms = (fresh.iter().map(|s| s * s).sum::<f32>() / fresh.len() as f32).sqrt();

            for (i, (s, w)) in history.iter().zip(&window).enumerate() {
                spectrum[i] = Complex::new(s * w, 0.0);
            }
            fft.process(&mut spectrum);
            let energy = |(lo, hi): (usize, usize)| {
                let sum: f32 = spectrum[lo..hi].iter().map(|c| c.norm_sqr()).sum();
                (sum / (hi - lo).max(1) as f32).sqrt() / FFT_SIZE as f32
            };
            AudioFrame {
                rms,
                bass: energy(bands[0]),
                mid: energy(bands[1]),
                treble: energy(bands[2]),
            }
        };
        let _ = app.emit("audio-frame", frame);
    }
}

fn build<T>(
    device: &cpal::Device,
    config: StreamConfig,
    buffer: &Arc<Mutex<VecDeque<f32>>>,
    failed: &Arc<AtomicBool>,
    max_len: usize,
) -> Result<cpal::Stream, Error>
where
    T: SizedSample,
    f32: FromSample<T>,
{
    let channels = config.channels.max(1) as usize;
    let buffer = buffer.clone();
    let failed_cb = failed.clone();
    let stream = device.build_input_stream(
        config,
        move |data: &[T], _: &cpal::InputCallbackInfo| {
            let Ok(mut b) = buffer.lock() else { return };
            for frame in data.chunks(channels) {
                let sum: f32 = frame.iter().map(|&s| s.to_sample::<f32>()).sum();
                b.push_back(sum / channels as f32);
            }
            let excess = b.len().saturating_sub(max_len);
            b.drain(..excess);
        },
        move |e: cpal::Error| {
            // Пропуски буфера и переключение маршрута поток переживает сам.
            if matches!(
                e.kind(),
                ErrorKind::Xrun | ErrorKind::DeviceChanged | ErrorKind::RealtimeDenied
            ) {
                return;
            }
            eprintln!("[audio] ошибка потока: {e}");
            failed_cb.store(true, Ordering::Relaxed);
        },
        None,
    )?;
    Ok(stream)
}
