// Gobble Dash — boot and the one loop.
// Screens: title -> play -> caught | escaped, with pause.
// The world advances in fixed 1/60 s steps so the run plays the
// same on any display rate. ?shot=start|play|caught|escaped
// (with &seed=N) stages that exact scene instead of running the
// loop, paints it twice and sets window.__shotReady for the
// screenshot pass.

import { GAME_CONFIG as CFG } from './config.js';
import { createRun, makeSeededRandom, EVENT_CAUGHT, EVENT_CORN, EVENT_DASH, EVENT_ESCAPED, EVENT_GRAVY, EVENT_HIT, EVENT_SHIELD } from './world.js';
import { PRESS_PAUSE, PRESS_START, createInput } from './input.js';
import { createRenderer, SCREEN_CAUGHT, SCREEN_ESCAPED, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE } from './render.js';
import { createSoundBank } from './audio.js';
import { stageShot } from './shots.js';

const STEP = 1 / 60;
const MAX_FRAME = 0.25;
const BEST_KEY = 'gobble-dash.best';

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : (Date.now() % 2147483647);

const canvas = document.getElementById('game');
const statusLine = document.getElementById('status');
const { run, resetRun, step } = createRun(makeSeededRandom(seed));
const renderer = createRenderer(canvas);
const sounds = createSoundBank();

function readBest() {
  try {
    return Number.parseInt(window.localStorage.getItem(BEST_KEY) ?? '0', 10) || 0;
  } catch {
    return 0;
  }
}

function saveBest(value) {
  try {
    window.localStorage.setItem(BEST_KEY, String(value));
  } catch {
    // Private windows turn storage off; the best score then
    // lasts this visit only.
  }
}

function pointInRect(point, rect) {
  return rect && point.x >= rect.x && point.x <= rect.x + rect.w && point.y >= rect.y && point.y <= rect.y + rect.h;
}

function runShotMode(name) {
  const staged = stageShot(name, { run, resetRun, step });
  let painted = 0;
  function paint() {
    renderer.draw(run, staged.screen, { best: staged.best, finalTime: staged.finalTime });
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas);
  let screen = SCREEN_TITLE;
  let best = readBest();
  let finalTime = 0;
  let accumulator = 0;
  let last = performance.now();
  let previousIntent = { jump: false, dash: false };
  let lastStepSound = 0;
  // A mouse click during play is a jump, for mouse-only players.
  let jumpQueued = false;

  function announce(message) {
    statusLine.textContent = message;
  }

  function startRun() {
    resetRun();
    accumulator = 0;
    finalTime = 0;
    screen = SCREEN_PLAY;
    sounds.unlock();
    sounds.startMusic();
    sounds.gobble();
    announce('Playing. Outrun the farmer, 400 yards to the woods.');
  }

  function endRun(escaped) {
    screen = escaped ? SCREEN_ESCAPED : SCREEN_CAUGHT;
    finalTime = run.elapsed;
    sounds.stopMusic();
    if (escaped) sounds.escaped();
    else sounds.caught();
    if (run.score > best) {
      best = Math.floor(run.score);
      saveBest(best);
    }
    announce(escaped
      ? `Free range! You made the woods in ${renderer.formatTime(finalTime)}.`
      : `Caught for Sunday roast at yard ${Math.floor(run.distanceYards)}.`);
  }

  function handleEvents(events) {
    if (events & EVENT_DASH) sounds.dash();
    if (events & EVENT_CORN) sounds.cornPickup();
    if (events & EVENT_GRAVY) sounds.gravySlurp();
    if (events & EVENT_SHIELD) {
      sounds.shieldBreak();
      announce('Feather shield saved you.');
    }
    if (events & EVENT_HIT) {
      sounds.hit();
      announce(run.lives === 1 ? 'Hit. One feather left.' : `Hit. ${run.lives} feathers left.`);
    }
    if (events & EVENT_CAUGHT) endRun(false);
    else if (events & EVENT_ESCAPED) endRun(true);
  }

  function handlePresses() {
    const presses = input.takePresses();
    const clicks = input.takeClicks();
    let clickedButton = false;
    for (const point of clicks) {
      if (pointInRect(point, renderer.buttons.start) || pointInRect(point, renderer.buttons.restart)) {
        clickedButton = true;
      }
    }
    if (screen === SCREEN_TITLE && (presses & PRESS_START || clickedButton)) {
      startRun();
      return;
    }
    if ((screen === SCREEN_CAUGHT || screen === SCREEN_ESCAPED) && (presses & PRESS_START || clickedButton)) {
      startRun();
      return;
    }
    if (screen === SCREEN_PLAY && presses & PRESS_PAUSE) {
      screen = SCREEN_PAUSED;
      sounds.stopMusic();
      announce('Paused.');
    } else if (screen === SCREEN_PAUSED && (presses & (PRESS_PAUSE | PRESS_START) || clickedButton)) {
      screen = SCREEN_PLAY;
      sounds.startMusic();
      announce('Playing.');
    }
    // Any click during play is a jump, for mouse-only players.
    if (screen === SCREEN_PLAY && clicks.length > 0) {
      jumpQueued = true;
    }
  }

  function playStep() {
    const held = input.intent();
    // Jump and dash fire on the press edge, not while held.
    const intent = {
      jump: (held.jump && !previousIntent.jump) || jumpQueued,
      duck: held.duck,
      dash: held.dash && !previousIntent.dash,
    };
    jumpQueued = false;
    previousIntent = { jump: held.jump, dash: held.dash };
    const events = step(STEP, intent);
    // Footstep tick while running on the ground.
    if (run.onGround && run.elapsed - lastStepSound > 0.34) {
      lastStepSound = run.elapsed;
      sounds.step();
    }
    handleEvents(events);
  }

  function titleStep() {
    // The title screen is alive: the turkey idles by the
    // farmhouse door and the farmer's silhouette paces behind.
    run.runningTime += STEP;
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    handlePresses();
    if (screen === SCREEN_TITLE) {
      while (accumulator >= STEP) {
        titleStep();
        accumulator -= STEP;
      }
    } else if (screen === SCREEN_PLAY) {
      while (accumulator >= STEP && screen === SCREEN_PLAY) {
        playStep();
        accumulator -= STEP;
      }
    } else {
      accumulator = 0;
    }
    renderer.draw(run, screen, { best, finalTime });
  }

  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      sounds.stopMusic();
      announce('Paused.');
    }
  });

  announce('Gobble Dash. Press Space or click to start the run.');
  // Read-only handle for automated play-tests (and curious players).
  window.__gobbleDash = {
    get screen() { return screen; },
    get run() { return run; },
    get best() { return best; },
  };
  requestAnimationFrame(frame);
}

if (shot) runShotMode(shot);
else runGame();
