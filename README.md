# Cell Racer

A 3D Mario Kart-style immune cell racing game built with zero-dependency WebGL2, Web Audio, and real-time 2–4 player WebSocket multiplayer. Glide directly through pulsing wet cobblestone arteries, capillaries, and veins as biologically realistic immune cells—no karts or wheels—collecting cytokine power-ups and weaving past tumbling red blood cells!

- **[Play Live (Solo + Online Multiplayer) →](https://cell-racer.cloud.run)**
- **[Play on GitHub Pages →](https://jsaucerman.github.io/Cell-Racer/)**

## Immune Cell Racers

| Racer | Specialty | Anatomy & Style |
| --- | --- | --- |
| **Neutrophil** | Balanced All-Rounder | Ruffled microvilli & glassy cytoplasm revealing a 3-lobed purple nucleus and enzyme granules |
| **T Cell** | High Speed & Sharp Drift | Translucent turquoise lymphocyte with dense round nucleus and forked TCR surface receptors |
| **Macrophage** | Heavy Tank | Undulating golden amoeboid pseudopods & kidney-shaped nucleus; shrugs off red blood cell bumps |
| **B Cell** | Rapid Accel & Mini-Turbo | Luminous coral-rose lymphocyte studded with branching Y-shaped surface antibodies |

## 4 Vascular Stages Per Lap

1. **Stage 1 • Aortic Archway** — Deep crimson-scarlet arterial walls and banked climb
2. **Stage 2 • Capillary Canyon** — Narrower golden-amber capillary bed with tight S-curves
3. **Stage 3 • Venous Return Tunnel** — Wide cerulean-teal vein with sub-endothelial venules and valve jump ramp
4. **Stage 4 • Coronary Bend** — Vibrant ruby-rose coronary curves sprinting into the finish arch

## Online Multiplayer (2–4 Players)

- Click **Online Multiplayer (2–4P)** on the title screen to **Create a Private Room** (with 4-letter code & 1-click invite link), **Join** a friend's room, or use **Quick Match**.
- Unfilled slots out of 4 are automatically filled with synced AI immune cells.
- All players share the same red blood cell stream seed, synchronized `3-2-1-GO` launch, 20 Hz real-time position sync, Y-Antibody & NET Trap item hits, and live podium standings.

## Controls

- **Accelerate / Brake:** `W` / `S` or `↑` / `↓` (or toggle **Auto-Gas**)
- **Steer:** `A` / `D` or `←` / `→`
- **Hop & Drift Mini-Turbo:** Hold `Space` or `Shift` while turning, release to boost
- **Use Bio-Item:** `E`, `F`, `X`, or `Enter`
- **Pause / Resume:** `Esc` or `P` (or the `⏸` button in the HUD)
- **Camera POV / Mute / Restart:** `C` / `M` / `R`
- **Mobile / Touch:** On-screen steering, drift, and item buttons appear automatically

## Running Locally

```bash
npm install
npm start
```

Then open `http://localhost:8080` in your browser (or open `index.html` directly for offline Solo mode).
