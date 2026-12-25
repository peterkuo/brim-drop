https://peterkuo.github.io/brim-drop/

# BRIM（極限張力）

Hold to drop water, cancel waves in the trough, push surface tension to 99.8%, and pass the brim cup URL to friends.

A single-screen static physics game built for iPhone, iPad, Android, and desktop browsers — zero external CDNs, zero external images or audio files, and full offline support.

## Gameplay

- **Minimal translucent vessels**: Narrow Flask, Wide Wineglass, Tilted Test Tube, and Lab Beaker in Endless rotation, plus a deterministic **Daily** irregular glass profile seeded by date.
- **Spring-wave surface & meniscus dome**: Coupled 1D spring-column simulation pinned to the glass rim above **95.0%**, forming a bulging surface-tension dome with rainbow chromatic dispersion up to the **99.8%** Golden Dome ceiling.
- **One-finger timing**: Press and hold anywhere on the glass (or hold `Space` / `Enter`) to grow a pendant droplet. Releasing in a wave **crest** amplifies splashes and risks overflow; releasing in a wave **trough** physically cancels the wave into mirror-stillness with a crystal chime and combo multiplier.
- **WebAudio Helmholtz resonance**: Pure synthesized water acoustics whose cavity pitch rises naturally as air volume shrinks. Crossing 95% quiets splash noise into a deep-water heartbeat and subtle glass-tension hum. Includes a mute toggle.
- **URL relay chain (`#b=...`)**: Above **80%**, tap **Pass cup** to encode vessel type, fill level, score, and chain count into a compact `#b=...` hash link. Opening a relay cup requires landing at least one safe drop before passing it back. Also includes a copyable Emoji battle report.

## Privacy & Page views

Game records, language preference, and mute state stay strictly in `localStorage` on your device. On the official site, [GoatCounter](https://www.goatcounter.com/help/privacy) counts online page visits under the fixed path `/brim-drop/` with a fixed title and random cache buster, excluding URL fragments (`#b=...`), query parameters, inputs, and gameplay actions. Local previews, offline launches, and downloaded HTML files skip counting.

## Updates and offline use

Browser tabs check for a new release when opened or reloaded. Installed home-screen apps keep a separate copy and update only when you tap **? → Check for updates and install**. Download the standalone HTML via `Ctrl+S`, `⌘S`, or **? → Download offline HTML** to keep a fixed snapshot that works offline and never auto-updates.

## Version history

Open **? → Version history** while online to try or download earlier archived releases (when available) in separate tabs with isolated preferences.

## Development

Use Node.js 22.15+ or 24+ and Git. Run from the project root:

```sh
node tools/icons.mjs
node tools/prepare-preview.mjs
node --test tools/verify.mjs
node tools/preview.mjs
```

## Author and license

Written under the pen name TaiOne (sounds like Taiwan). Hope these little tools bring Taiwan a little closer to your heart.

[MIT License](LICENSE) · [Handoff](docs/HANDOFF.md)
