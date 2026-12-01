# GameBallStudio

A browser-based Blockly playground for designing games with the Play Impossible GameBall.

## Getting started
Enable GitHub Pages for the repository's default branch and root directory. Open the published HTTPS site in Chrome or Edge, connect a GameBall or select Try simulator, choose a starter game, edit its blocks, and press Play.

## Starter games
- Shake Battle: score for detected shakes.
- Toss & Catch: score for detected catches.
- Sky High: score based on estimated airtime.
- Steady Hands: score each second when acceleration magnitude is near gravity.
- Power Shake: extra points for higher acceleration.

## Programming
Event blocks run on start, shake, toss, catch, each sample, each second, and end. Game blocks control scoring, duration (at start), messages, sounds, colors and finishing. Sensor values can be combined with math, logic and text blocks. A bounded block interpreter runs locally without evaluating arbitrary JavaScript. Projects autosave in the browser and can be exported/imported as JSON. Round data and local leaderboards are available.

## Hardware and limitations
The initial BLE driver uses GameBallLab's working Ball 1 Accelerometer A service (configuration 0x37, little-endian signed axes, provisional 0.0008 g/count scale). Device timestamps are reconstructed using an estimated 32768 Hz tick rate. Secondary accelerometer, magnetometer and combined streaming are deliberately excluded. Ball 2 is unverified. Shake, toss, catch and airtime are heuristic estimates; physical gameplay needs testing. Steady Hands tests magnitude, not true immobility. Simulation is labeled. Blockly 11.2.2 loads from jsDelivr and requires network access on first load. Data stays in the browser; no backend is required.
