# NES Donkey Kong - Web Edition

A faithful HTML5 Canvas recreation of the classic NES Donkey Kong Level 1 (25m).

![NES Donkey Kong](https://img.shields.io/badge/NES-Donkey%20Kong-red?style=flat-square)

## Play

Open `index.html` in any modern browser. No build step, no dependencies.

## Controls

| Key | Action |
|-----|--------|
| ← → | Move left / right |
| ↑ ↓ | Climb ladders |
| Space | Jump |
| Space / Enter | Start game |

## Features

- Classic 25m stage with 6 tilted girder platforms
- Donkey Kong barrel-throwing AI with proper zigzag roll path
- Ladder climbing (including broken ladders)
- Hammer power-up (smash barrels and fire enemies)
- Fire enemies spawning from the oil drum
- Pauline with alternating "HELP!" / ♥ animation
- NES-accurate pixel sprites and 8-bit color palette
- Web Audio API square-wave sound effects
- Score system: +100 jump over barrel, +300 hammer smash, bonus timer
- Lives, game over, level progression with increasing difficulty
- High score tracking (per session)

## Files

| File | Description |
|------|-------------|
| `index.html` | Entry point, 256×240 NES resolution with pixel scaling |
| `game.js` | Game engine: physics, collision, AI, game loop |
| `sprites.js` | Pixel sprite data and NES-style bitmap font |
| `sound.js` | Web Audio API sound effects |

## License

This is a fan recreation for educational purposes. Donkey Kong is a trademark of Nintendo.
