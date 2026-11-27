// Gobble Dash — the screenshot scenes behind ?shot=start|play|
// caught|escaped. Each scene plays the real rules forward from a
// fresh run with a simple autopilot (jump the oven or the knife
// shadow ahead, duck the farmer's net, dash when the gap gets
// tight), so the frame is what a real game looks like and the
// same seed always gives the same frame. The play scene then
// nudges the composition — one knife telegraph mid-screen, one
// oven right of centre — using the game's own entities.

import { GAME_CONFIG as CFG } from './config.js';
import { EVENT_CAUGHT, EVENT_ESCAPED, KIND_KNIFE, KIND_OVEN } from './world.js';
import { SCREEN_CAUGHT, SCREEN_ESCAPED, SCREEN_PLAY, SCREEN_TITLE } from './render.js';

const STEP = 1 / 60;
const MAX_STEPS = 9000;

/** The autopilot's eyes: the nearest ground hazard ahead of the turkey. */
function nearestHazard(run) {
  let nearest = null;
  for (const entity of run.entities) {
    if (entity.kind !== KIND_OVEN && entity.kind !== KIND_KNIFE) continue;
    const ahead = entity.x - CFG.turkeyX;
    if (ahead < -60 || ahead > 320) continue;
    if (!nearest || entity.x < nearest.x) nearest = entity;
  }
  return nearest;
}

function autopilot(run, jumpGap) {
  const hazard = nearestHazard(run);
  // Gap from the turkey's beak to the hazard's near edge. The
  // jump clears an oven when started roughly 14-90 px out, so
  // the pilot jumps inside that window and ducks the net lunge.
  const gap = hazard ? hazard.x - (CFG.turkeyX + 28) : Infinity;
  const jump = Boolean(hazard && gap < jumpGap && gap > -20 && run.onGround);
  const duck = Boolean(run.lunging);
  const dash = run.dashCooldownLeft <= 0 && run.farmerGap < 14 && !hazard;
  return { jump, duck, dash };
}

/** A near-perfect pilot for the escaped scene: exact jump timing, dash when clear. */
function perfectPilot(run) {
  const pilot = autopilot(run, 60);
  if (!pilot.jump && run.dashCooldownLeft <= 0 && run.farmerGap < 20) pilot.dash = true;
  return pilot;
}

/**
 * Play the real rules forward until `stop` says so. Returns the
 * events of the last step, or 0 when the step budget runs out.
 */
function simulate(game, pilot, stop) {
  let events = 0;
  for (let i = 0; i < MAX_STEPS; i += 1) {
    events = game.step(STEP, pilot(game.run));
    if (stop(game.run, events)) return events;
    if (events & (EVENT_CAUGHT | EVENT_ESCAPED)) return events;
  }
  return events;
}

function composePlayFrame(game) {
  const run = game.run;
  // One knife telegraph mid-screen, with its blade already
  // falling above the shadow — the blade, not just the shadow,
  // is what has to read at a glance. Reuse an existing
  // telegraph's x when the sim left one in range so the shadow
  // and the blade line up.
  let knifeX = null;
  for (const entity of run.entities) {
    if (entity.kind === KIND_KNIFE && entity.phase === 'telegraph' && entity.x > 400 && entity.x < 760) {
      knifeX = entity.x;
    }
  }
  if (knifeX === null) {
    knifeX = 460;
    run.entities.push({
      kind: KIND_KNIFE, x: knifeX, y: -140, w: 34, h: 120,
      phase: 'telegraph', timer: CFG.knifeTelegraphSeconds * 0.7, groundX: knifeX,
    });
  }
  const hasFallingBlade = run.entities.some(
    (e) => e.kind === KIND_KNIFE && e.phase === 'falling',
  );
  if (!hasFallingBlade) {
    run.entities.push({
      kind: KIND_KNIFE, x: knifeX, y: CFG.groundY - 360, w: 34, h: 120,
      phase: 'falling', timer: CFG.knifeFallSeconds * 0.5, groundX: knifeX,
    });
  }
  const hasOven = run.entities.some((e) => e.kind === KIND_OVEN && e.x > 740 && e.x < 1020);
  if (!hasOven) {
    run.entities.push({ kind: KIND_OVEN, x: 860, y: CFG.groundY - 74, w: 72, h: 74, flame: 2 });
  }
  // A corn arc to chase, mid-screen.
  run.entities.push({ kind: 'corn', x: 700, y: CFG.groundY - 150, w: 34, h: 40, bob: 1 });
  run.entities.push({ kind: 'corn', x: 752, y: CFG.groundY - 150, w: 34, h: 40, bob: 3 });
}

/** Drop shadow-only knives: a telegraph shadow with no blade in
 *  frame reads as a stray floating smudge on an end screen. */
function stripTelegraphShadows(run) {
  for (let i = run.entities.length - 1; i >= 0; i -= 1) {
    if (run.entities[i].kind === KIND_KNIFE && run.entities[i].phase === 'telegraph') {
      run.entities.splice(i, 1);
    }
  }
}

/**
 * Set the game to the named scene and return the screen to draw
 * over it, the best score to show and the final time for the
 * escaped screen.
 */
export function stageShot(name, game) {
  if (name === 'caught') {
    game.resetRun();
    // A reckless turkey: never jumps, never dashes, walks into
    // every oven until the farmer has it.
    simulate(game, () => ({ jump: false, duck: false, dash: false }),
      (run, events) => Boolean(events & EVENT_CAUGHT));
    stripTelegraphShadows(game.run);
    return { screen: SCREEN_CAUGHT, best: Math.floor(game.run.score), finalTime: game.run.elapsed };
  }

  if (name === 'escaped') {
    // A real full run, flown by the pilot: 400 yards, every
    // hazard jumped honestly, so the score and the time on the
    // end screen are a run that really happened.
    game.resetRun();
    let events = simulate(game, (run) => autopilot(run, 75),
      (run, ev) => Boolean(ev & EVENT_ESCAPED));
    if (!(events & EVENT_ESCAPED)) {
      game.resetRun();
      events = simulate(game, perfectPilot,
        (run, ev) => Boolean(ev & EVENT_ESCAPED));
    }
    stripTelegraphShadows(game.run);
    return { screen: SCREEN_ESCAPED, best: Math.floor(game.run.score), finalTime: game.run.elapsed };
  }

  if (name === 'play') {
    game.resetRun();
    simulate(game, (run) => autopilot(run, 75),
      (run) => run.distanceYards >= 205);
    composePlayFrame(game);
    return { screen: SCREEN_PLAY, best: 0, finalTime: 0 };
  }

  // start: the title scene, alive — the turkey by the farmhouse
  // door, the farmer's silhouette pacing behind it. Props sit in
  // the open left half (corn by the turkey, oven just left of
  // the title panel) so none of them hides behind the panel.
  game.resetRun();
  game.run.runningTime = 2.4;
  game.run.entities.push({ kind: 'corn', x: 400, y: CFG.groundY - 46, w: 34, h: 40, bob: 1 });
  game.run.entities.push({ kind: 'corn', x: 452, y: CFG.groundY - 46, w: 34, h: 40, bob: 3 });
  game.run.entities.push({ kind: KIND_OVEN, x: 560, y: CFG.groundY - 74, w: 72, h: 74, flame: 2 });
  return { screen: SCREEN_TITLE, best: 0, finalTime: 0 };
}
