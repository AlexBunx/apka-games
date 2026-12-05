# Chat Climber — Telegram-native design v2

## Direction

Keep the game inside the visual language of a Telegram chat: familiar chat wallpaper, white incoming bubbles, pale green outgoing bubbles, compact timestamps, blue read ticks, a Telegram-blue action button, and a simple chat header. The player's pixel sprite supplies the game's own identity; the interface around it stays close to the Telegram Mini App host.

## Color and type

| Role | Color |
| --- | --- |
| Chat wallpaper, light | `#DCE8EB` |
| Incoming bubble | `#FFFFFF` |
| Outgoing bubble | `#E1FFC7` |
| Main text | `#212121` |
| Time / secondary text | `#707579` |
| Telegram blue / action | `#3390EC` |
| Blue hover / pressed | `#2477C8` |
| Enemy accent | `#F05B50` |
| Dark wallpaper | `#17232E` |
| Dark header and HUD | `#17212B` |

Use the system sans-serif stack `-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif`. Message text is 13–15 CSS px, sender labels 12 px, time 11 px, and the header title 17 px semibold. Keep live message text as text rendered by canvas, not baked into images.

## Chat elements

- Incoming bubbles are white; outgoing bubbles are pale green. Use a short tail, 10–12 px radius, a 1 px neutral edge, and almost no shadow.
- Outgoing messages show a compact time and two Telegram-blue check strokes. Incoming groups may show a sender name in Telegram blue.
- Photos use a white media bubble with a large, simple preview. Voice notes use a blue play circle, a clean waveform, and a duration label.
- Enemy messages retain the chat bubble layout. Mark them with a coral edge or compact role badge, and reserve red for the threat label/health indicator.
- Date separators and typing states are small pill-shaped chat system elements.
- Use a low-contrast chat wallpaper made of familiar line doodles. Keep the drawings behind text and reduce their contrast further in dark mode.

## HUD and controls

- Keep score and lives in compact white (light theme) or dark (night theme) pills below the chat header.
- Use Telegram blue for the fire control and pickup affordances. Draw the active weapon icon separately over the button.
- The fire button is 82 CSS px across with an 88 px minimum hit area. Press feedback scales to 0.94 and brightens its inner ring.
- Keep the chat header at a 50 CSS px height. Respect safe-area insets in the actual game canvas.

## Sky and theme progression

Preserve the game's time-of-day progression with small shifts in the chat wallpaper rather than replacing it with a scenic sky. The light variants stay within muted blue-gray chat colors; night switches to `#17232E` with pale doodles and dark header/HUD surfaces. Incoming and outgoing bubble fills remain high-contrast in both modes.

## Sprite and asset delivery

`hero.png` is a transparent four-frame horizontal sprite sheet. Each frame is 44×68 physical pixels at @2x, in order: idle, jump, fall, fire. Keep all four poses on the same baseline and facing direction so Claude can use the sheet without changing the existing canvas physics. Character appearance follows the supplied photo and video references; pixel-art rendering follows the supplied pixel-art references. The face is kept unobstructed to preserve likeness at the in-game 22×34 CSS px display size.

Other assets are transparent PNGs @2x where appropriate: weapon icons 128×128, pickup ring 144×144, fire button 328×328, and hearts 96×96. Wallpaper tiles are 440×440. File names match the v1 handoff contract.

## Files

- `mockups/start.png` — chat-native start state.
- `mockups/play-day.png` — light Telegram chat wallpaper and gameplay HUD.
- `mockups/play-night.png` — dark chat theme, reduced lives, active laser.
- `mockups/weapon-pickup.png` — shotgun pickup state.
- `mockups/game-over.png` — final score and replay actions.
- `assets/hero.png` — pixel-art hero spritesheet.
- `assets/weapon-{pistol,shotgun,smg,laser,rocket}.png`
- `assets/pickup-ring.png`, `assets/fire-button.png`, `assets/heart-{full,empty}.png`
- `assets/bg-tile-{light,dark}.png`

The mockups describe the visual direction. They do not change game mechanics or replace live chat text with images.
