// Gobble Dash — the run itself: distance, hazards, pickups, the
// farmer closing in, and the Gobble Dash burst. No drawing and no
// browser here: step() takes the player's intent and the clock and
// returns what happened as event flags, so the loop can react with
// sound and screens without the world knowing about either.

import { GAME_CONFIG as CFG } from './config.js';

export const KIND_OVEN = 'oven';
export const KIND_KNIFE = 'knife';
export const KIND_CORN = 'corn';
export const KIND_GRAVY = 'gravy';

export const EVENT_HIT = 1;
export const EVENT_CORN = 2;
export const EVENT_GRAVY = 4;
export const EVENT_DASH = 8;
export const EVENT_CAUGHT = 16;
export const EVENT_ESCAPED = 32;
export const EVENT_SHIELD = 64;

// Small deterministic generator so a seed always replays the
// same spawn pattern (the screenshot scenes rely on it).
export function makeSeededRandom(seed) {
  let state = seed >>> 0 || 1;
  return function nextRandom() {
    state = (state + 0x6d2b79f5) >>> 0;
    let value = state;
    value = Math.imul(value ^ (value >>> 15), value | 1);
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  };
}

function between(random, low, high) {
  return low + random() * (high - low);
}

function boxesOverlap(a, b) {
  return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
}

export function createRun(random) {
  const run = {
    distanceYards: 0,
    elapsed: 0,
    score: 0,
    lives: CFG.startLives,
    shield: CFG.startShield,
    farmerGap: CFG.farmerStartGap,
    dashTimeLeft: 0,
    dashCooldownLeft: 0,
    gravyTimeLeft: 0,
    invulnerable: 0,
    cornCollected: 0,
    gravyCollected: 0,
    hazardsDodged: 0,
    // Net lunge: when the farmer gets within 5 m he winds up a
    // net grab. Duck under it; standing there costs a feather.
    lunging: false,
    lungeTimer: 0,
    lungeCooldown: 4,
    // Turkey vertical state: y is the feet position on the ground line.
    turkeyY: CFG.groundY,
    turkeyVy: 0,
    ducking: false,
    onGround: true,
    runningTime: 0,
    // Spawn cursors measured in yards of travel.
    nextOvenYard: 42,
    nextKnifeYard: 30,
    nextCornYard: 16,
    nextGravyYard: 90,
    entities: [],
  };

  function turkeyBox() {
    // The hitbox is narrower than the drawing (a tucked bird),
    // so a well-timed jump really clears an oven.
    const height = run.ducking ? CFG.duckHeight : CFG.turkeyHeight;
    return {
      x: CFG.turkeyX - 26,
      y: run.turkeyY - height,
      w: 52,
      h: height,
    };
  }

  function resetRun() {
    run.distanceYards = 0;
    run.elapsed = 0;
    run.score = 0;
    run.lives = CFG.startLives;
    run.shield = CFG.startShield;
    run.farmerGap = CFG.farmerStartGap;
    run.dashTimeLeft = 0;
    run.dashCooldownLeft = 0;
    run.gravyTimeLeft = 0;
    run.invulnerable = 0;
    run.cornCollected = 0;
    run.gravyCollected = 0;
    run.hazardsDodged = 0;
    run.lunging = false;
    run.lungeTimer = 0;
    run.lungeCooldown = 4;
    run.turkeyY = CFG.groundY;
    run.turkeyVy = 0;
    run.ducking = false;
    run.onGround = true;
    run.runningTime = 0;
    run.nextOvenYard = 42;
    run.nextKnifeYard = 30;
    run.nextCornYard = 16;
    run.nextGravyYard = 90;
    run.entities.length = 0;
  }

  function spawnOven(x) {
    run.entities.push({ kind: KIND_OVEN, x, y: CFG.groundY - 74, w: 72, h: 74, flame: random() * 6 });
  }

  function spawnKnife(x) {
    // A knife first shows only its shadow on the ground (the
    // telegraph), then drops. The turkey must not be under it.
    run.entities.push({
      kind: KIND_KNIFE, x, y: -140, w: 34, h: 120,
      phase: 'telegraph', timer: CFG.knifeTelegraphSeconds, groundX: x,
    });
  }

  function spawnCorn(x, high) {
    const y = high ? CFG.groundY - 150 : CFG.groundY - 46;
    run.entities.push({ kind: KIND_CORN, x, y, w: 34, h: 40, bob: random() * 6 });
  }

  function spawnGravy(x) {
    run.entities.push({ kind: KIND_GRAVY, x, y: CFG.groundY - 52, w: 52, h: 44, bob: random() * 6 });
  }

  function spawnAhead() {
    const edge = CFG.width + 120;
    // If the distance ever jumps ahead (a staged scene), skip
    // the backlog instead of dumping a pile of hazards at once.
    if (run.distanceYards - run.nextOvenYard > 200) run.nextOvenYard = run.distanceYards + CFG.ovenMinGapYards;
    if (run.distanceYards - run.nextKnifeYard > 200) run.nextKnifeYard = run.distanceYards + CFG.knifeMinGapYards;
    if (run.distanceYards - run.nextCornYard > 200) run.nextCornYard = run.distanceYards + CFG.cornMinGapYards;
    if (run.distanceYards - run.nextGravyYard > 200) run.nextGravyYard = run.distanceYards + CFG.gravyEveryYards;
    while (run.distanceYards >= run.nextOvenYard) {
      spawnOven(edge + between(random, 0, 260));
      run.nextOvenYard += between(random, CFG.ovenMinGapYards, CFG.ovenMaxGapYards);
    }
    while (run.distanceYards >= run.nextKnifeYard) {
      // Knives aim at the ground the turkey is about to reach: the
      // shadow scrolls left with the world and lands near the turkey.
      spawnKnife(CFG.turkeyX + between(random, 250, 470));
      run.nextKnifeYard += between(random, CFG.knifeMinGapYards, CFG.knifeMaxGapYards);
    }
    while (run.distanceYards >= run.nextCornYard) {
      const base = edge + between(random, 0, 180);
      const high = random() < 0.5;
      spawnCorn(base, high);
      spawnCorn(base + 52, high);
      spawnCorn(base + 104, high);
      run.nextCornYard += between(random, CFG.cornMinGapYards, CFG.cornMaxGapYards);
    }
    while (run.distanceYards >= run.nextGravyYard) {
      spawnGravy(edge + between(random, 0, 200));
      run.nextGravyYard += CFG.gravyEveryYards;
    }
  }

  function takeHit(events) {
    if (run.invulnerable > 0) return events;
    if (run.shield) {
      run.shield = false;
      run.invulnerable = CFG.invulnerableSeconds;
      run.farmerGap = Math.max(2, run.farmerGap - CFG.farmerHitPenalty / 2);
      return events | EVENT_SHIELD;
    }
    run.lives -= 1;
    run.invulnerable = CFG.invulnerableSeconds;
    run.farmerGap = Math.max(2, run.farmerGap - CFG.farmerHitPenalty);
    events |= EVENT_HIT;
    if (run.lives <= 0) events |= EVENT_CAUGHT;
    return events;
  }

  /**
   * Advance the run by dt seconds. intent: { jump, duck, dash }.
   * Returns event flags for the frame.
   */
  function step(dt, intent) {
    let events = 0;
    run.elapsed += dt;
    run.runningTime += dt;
    if (run.invulnerable > 0) run.invulnerable -= dt;
    if (run.dashCooldownLeft > 0) run.dashCooldownLeft -= dt;
    if (run.dashTimeLeft > 0) run.dashTimeLeft -= dt;
    if (run.gravyTimeLeft > 0) run.gravyTimeLeft -= dt;

    // Dash: a short burst, then a visible cooldown.
    if (intent.dash && run.dashCooldownLeft <= 0 && run.dashTimeLeft <= 0) {
      run.dashTimeLeft = CFG.dashDuration;
      run.dashCooldownLeft = CFG.dashCooldown;
      events |= EVENT_DASH;
    }

    // Jump and duck.
    if (intent.jump && run.onGround) {
      run.turkeyVy = CFG.jumpVelocity;
      run.onGround = false;
    }
    run.ducking = Boolean(intent.duck) && run.onGround;
    if (!run.onGround) {
      run.turkeyVy += CFG.gravity * dt;
      run.turkeyY += run.turkeyVy * dt;
      if (run.turkeyY >= CFG.groundY) {
        run.turkeyY = CFG.groundY;
        run.turkeyVy = 0;
        run.onGround = true;
      }
    }

    // Speed: base, multiplied by dash and gravy bursts. Ducking
    // tucks the turkey into a slide, a touch faster.
    let speedMultiplier = 1;
    if (run.dashTimeLeft > 0) speedMultiplier *= CFG.dashSpeedMultiplier;
    if (run.gravyTimeLeft > 0) speedMultiplier *= CFG.gravySpeedMultiplier;
    if (run.ducking) speedMultiplier *= 1.12;
    const yardsPerSecond = CFG.baseYardsPerSecond * speedMultiplier;
    const yardsNow = yardsPerSecond * dt;
    run.distanceYards += yardsNow;
    run.score += yardsNow * CFG.pointsPerYard;
    const scrollPx = yardsNow * CFG.pxPerYard;

    // The farmer: drifts closer while the turkey dawdles, falls
    // behind on every burst. Gap zero means caught.
    run.farmerGap += CFG.farmerDriftPerSecond * dt;
    if (run.dashTimeLeft > 0) run.farmerGap += CFG.farmerDashGainPerSecond * dt;
    if (run.gravyTimeLeft > 0) run.farmerGap += CFG.farmerGravyGainPerSecond * dt;
    if (run.farmerGap > CFG.farmerMaxGap) run.farmerGap = CFG.farmerMaxGap;
    if (run.farmerGap <= 0) {
      run.farmerGap = 0;
      return events | EVENT_CAUGHT;
    }

    // Net lunge: up close, the farmer winds up and grabs. Duck!
    run.lungeCooldown -= dt;
    if (run.lunging) {
      run.lungeTimer -= dt;
      if (run.lungeTimer <= 0) {
        run.lunging = false;
        run.lungeCooldown = 6;
        if (run.ducking) {
          run.farmerGap = Math.min(CFG.farmerMaxGap, run.farmerGap + 4);
          run.hazardsDodged += 1;
        } else {
          events = takeHit(events);
        }
      }
    } else if (run.farmerGap <= 5 && run.lungeCooldown <= 0) {
      run.lunging = true;
      run.lungeTimer = 0.7;
    }

    spawnAhead();

    const turkey = turkeyBox();
    for (let i = run.entities.length - 1; i >= 0; i -= 1) {
      const entity = run.entities[i];
      // Every hazard and pickup is glued to the ground, so it
      // scrolls left with the world in every phase.
      entity.x -= scrollPx;
      if (entity.kind === KIND_KNIFE) {
        if (entity.phase === 'telegraph') {
          entity.timer -= dt;
          if (entity.timer <= 0) {
            entity.phase = 'falling';
            entity.timer = CFG.knifeFallSeconds;
          }
        } else if (entity.phase === 'falling') {
          const progress = 1 - entity.timer / CFG.knifeFallSeconds;
          entity.y = -140 + progress * (CFG.groundY - 118 + 140);
          entity.timer -= dt;
          if (entity.timer <= 0) {
            entity.phase = 'stuck';
            entity.timer = 1.1;
            entity.y = CFG.groundY - 118;
            // A knife that lands on the turkey while it is low hits.
            if (boxesOverlap(turkey, entity) && run.turkeyY > CFG.groundY - 70) {
              events = takeHit(events);
            }
          }
        } else {
          entity.timer -= dt;
          // A stuck blade is a low obstacle: jump over it.
          if (boxesOverlap(turkey, entity) && run.turkeyY > CFG.groundY - 56) {
            events = takeHit(events);
          }
          if (entity.timer <= 0) {
            run.entities.splice(i, 1);
            run.hazardsDodged += 1;
            continue;
          }
        }
        if (entity.x + entity.w < -80) {
          run.entities.splice(i, 1);
          continue;
        }
      } else {
        if (entity.x + entity.w < -80) {
          if (entity.kind === KIND_OVEN) run.hazardsDodged += 1;
          run.entities.splice(i, 1);
          continue;
        }
        if (entity.kind === KIND_OVEN) {
          // Jump it: only the turkey's feet below the oven top count.
          if (boxesOverlap(turkey, entity) && run.turkeyY > CFG.groundY - 56) {
            events = takeHit(events);
          }
        } else if (entity.kind === KIND_CORN) {
          if (boxesOverlap(turkey, entity)) {
            run.entities.splice(i, 1);
            run.score += CFG.cornPoints;
            run.cornCollected += 1;
            run.farmerGap = Math.min(CFG.farmerMaxGap, run.farmerGap + 0.4);
            events |= EVENT_CORN;
            continue;
          }
        } else if (entity.kind === KIND_GRAVY) {
          if (boxesOverlap(turkey, entity)) {
            run.entities.splice(i, 1);
            run.score += CFG.gravyPoints;
            run.gravyCollected += 1;
            run.gravyTimeLeft = CFG.gravyDuration;
            events |= EVENT_GRAVY;
            continue;
          }
        }
      }
    }

    if (run.distanceYards >= CFG.totalYards) {
      run.distanceYards = CFG.totalYards;
      return events | EVENT_ESCAPED;
    }
    return events;
  }

  resetRun();
  return { run, resetRun, step, turkeyBox };
}
