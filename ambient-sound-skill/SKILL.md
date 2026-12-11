---
name: ambient-sound-generator
description: >
  Synthesize studio-quality 16-bit Stereo WAV ambient sound files (rain, close
  raindrops, distant rolling thunder, flowing mountain stream, wind gusts,
  ocean waves, and crackling fireplace) offline with zero external dependencies
  and optional seamless loop crossfade. Use whenever the user asks to create,
  mix, or export rain or nature sound audio files (.wav) for sleep, focus,
  video backgrounds, podcasts, or apps.
---

# Ambient Sound Generator Skill

This skill provides a self-contained, zero-dependency Node.js DSP synthesizer (`scripts/generate-ambient.mjs`) that renders realistic multi-layer nature soundscapes directly into uncompressed **16-bit Stereo PCM `.wav`** files.

## Requirements

- Node.js 18+ (no `npm install`, no FFmpeg, no external API keys required).

## Quick Workflow

1. Identify the user's desired soundscape (rain, stream, wind, ocean waves, crackling fireplace, thunder, or a custom mix), duration, sample rate, and output path.
2. Run `scripts/generate-ambient.mjs` with either a built-in `--preset` or explicit layer levels (`0`–`100`).
3. Verify the output file path and report duration, file size, and whether seamless looping is enabled.

## Built-in Presets

Use `--preset <name>` for instant curated mixes (you can override any individual layer alongside a preset):

| Preset | Description |
| :--- | :--- |
| `night-rain` | Warm steady night rain, soft droplets, subtle wind & distant thunder |
| `rain-fireplace` | Gentle rain blended with cozy crackling wood fireplace |
| `forest-stream` | Babbling mountain stream with light foliage breeze |
| `sunset-ocean` | Rhythmic ocean surf waves with coastal breeze |
| `winter-hearth` | Pure crackling fireplace and warm hearth rumble |
| `summer-downpour` | Heavy crisp summer rain with distant rolling thunder |
| `midnight-storm` | Intense downpour, strong wind gusts, and rolling thunder |

## CLI Reference

```bash
node scripts/generate-ambient.mjs [options]
```

### Layer Parameters (`0` to `100`)

- `--rain <n>`: Steady ambient rain wash
- `--droplets <n>`: Individual close raindrop impacts & patter
- `--thunder <n>`: Procedural distant rolling thunder events
- `--stream <n>`: Flowing brook water with Minnaert bubble resonances
- `--wind <n>`: Sweeping wind gusts across foliage
- `--ocean <n>`: Slow rhythmic ocean surf waves and receding shoreline foam
- `--fireplace <n>`: Warm dancing flame rumble and crisp wood-fiber crackles

### Master & Export Flags

- `--tone <n>`: Master low-pass brightness (`0` warm indoor ~1.5 kHz to `100` open air ~15 kHz; default `55`)
- `--width <n>`: Mid/Side stereo width (`0` mono to `100` wide; default `80`)
- `--volume <n>`: Master output gain (`0` to `100`; default `84`)
- `--duration <s>`: Length in seconds (`1` to `600`; default `30`)
- `--rate <hz>`: Sample rate, `44100` or `48000` (default `44100`)
- `--loop` / `--no-loop`: Equal-power cosine crossfade from tail into head for click-free infinite looping (default `--loop`)
- `--seed <n>`: Deterministic integer seed for reproducible renders
- `--output <path>` (`-o`): Destination `.wav` file path (default `ambient-sound.wav`)

## Examples

Generate a 60-second seamless night rain WAV:

```bash
node scripts/generate-ambient.mjs --preset night-rain --duration 60 --loop --output ./mua-dem-60s.wav
```

Generate a custom mix of rain + crackling fireplace (2 minutes, 48 kHz):

```bash
node scripts/generate-ambient.mjs --rain 55 --droplets 30 --fireplace 85 --wind 15 --tone 42 --duration 120 --rate 48000 --loop --output ./mua-bep-lua-2m.wav
```

Generate a pure flowing stream & gentle wind track (45 seconds):

```bash
node scripts/generate-ambient.mjs --stream 88 --wind 40 --duration 45 --loop --output ./suoi-chay-45s.wav
```

Generate sunset ocean waves without looping:

```bash
node scripts/generate-ambient.mjs --preset sunset-ocean --duration 90 --no-loop --output ./song-bien-90s.wav
```
