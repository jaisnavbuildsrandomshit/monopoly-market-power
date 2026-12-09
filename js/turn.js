/* turn.js — cue the camera, dice, token walk, and caption for a beat. */
(function () {
  'use strict';

  const TURN = (window.TURN = {});
  const SPEAKERS = {
    opening: 0,
    'speaker 1': 0, 'speaker 2': 1, 'speaker 3': 2,
    'speaker 4': 3, 'speaker 5': 4, 'speaker 6': 5,
    sources: 5
  };
  const TILE_COUNT = 40;
  /* Live-talk pacing: keypress -> card settled in about 5 s on the longest
     roll beat. A walk never takes more than WALK_MAX_SECONDS: long routes
     take bigger strides (two tiles a hop) rather than frantic little steps. */
  const WALK_SECONDS_PER_TILE = 0.62;
  const WALK_MAX_SECONDS = 3.5;
  const HOP_MIN_SECONDS = 0.44;     // fastest hop that still reads as a hop
  const MAX_HOPS = 8;
  const DICE_DWELL = 0.9;           // the piece sets off as the dice settle (roll is 1.4 s)
  const CARD_LEAD = 1.0;            // the card starts lifting this long before landing
  const CARD_AFTER_ROLL = 1.9;      // on a roll beat the dice are read before any card
  // The dice punctuate each speaker's turn, not every slide: one roll on the
  // first beat of speakers 2-6, and on speaker 1's second beat (their first
  // beat is the opening crane). The piece still walks on the other beats.
  const ROLL_BEATS = new Set(['s02', 's04', 's07', 's10', 's13', 's16']);
  const MISSING_DICE_DELAY = 0.15;
  const START_DELAY = 0.6;          // let the lens start its move before the piece goes
  const CARD_SAFETY = 1.0;          // extra seconds before the card comes regardless
  const TITLE_CARD_DELAY = 3.2;     // s01: let the opening crane land first
  const DEFAULT_OPTIONS = {};

  let engine, world, pieces, pov, cap;
  let pending = null;
  let diceInPlay = null;
  let followToken = null;
  let followArmed = false;

  function releaseFollow() {
    followToken = null;
    followArmed = false;
    if (pov && pov.follow) {
      try { pov.follow(false); } catch (error) { /* camera is optional */ }
    }
  }

  function cancelTurn() {
    pending = null;
    if (engine && engine.clearTweens) engine.clearTweens('dice-hide');
    if (pov && pov.focusDice) pov.focusDice(false);
    releaseFollow();
    const dice = diceInPlay;
    diceInPlay = null;
    if (dice && typeof dice.hide === 'function') {
      try { dice.hide(); } catch (error) { /* Dice cleanup cannot block navigation. */ }
    }
  }

  function startFollow(token) {
    followToken = token;
    followArmed = false;
    if (pov && pov.follow) {
      try { pov.follow(true); } catch (error) { /* camera is optional */ }
    }
  }

  function startWalk(turn) {
    // The turn object is the callback's ticket; navigation invalidates it.
    if (pending !== turn || turn.walking) return;
    turn.walking = true;
    turn.elapsed = 0;
    turn.landed = 0;
    if (pov && pov.focusDice) pov.focusDice(false);

    // Let the dice be read for a moment, then clear them off the street.
    if (diceInPlay && typeof diceInPlay.hide === 'function') {
      const settled = diceInPlay;
      engine.animate({
        dur: 1.6,
        tag: 'dice-hide',
        update: function () {},
        done: function () { try { settled.hide(); } catch (error) {} }
      });
    }

    if (turn.hopInPlace) {
      // Same tile as last beat: the piece still answers the turn with one hop.
      turn.walkSeconds = WALK_SECONDS_PER_TILE;
      turn.token.moveTo(turn.target, turn.walkSeconds, { hop: true });
      return;
    }
    const distance = Math.abs(turn.target - turn.token.tileIndex);
    const steps = Math.max(1, Math.min(distance, TILE_COUNT - distance));
    const stride = Math.max(1, Math.ceil(steps / MAX_HOPS));
    const hops = Math.ceil(steps / stride);
    const perHop = Math.max(HOP_MIN_SECONDS,
      Math.min(WALK_SECONDS_PER_TILE * Math.min(stride, 1.3), WALK_MAX_SECONDS / hops));
    turn.walkSeconds = hops * perHop;
    turn.token.moveTo(turn.beat.highlight, turn.walkSeconds, { stride: stride });
    // The camera rides with the piece while it walks, then lets go.
    startFollow(turn.token);
  }

  function rollDice(dice, turn) {
    turn.remaining = DICE_DWELL;
    diceInPlay = dice;
    try {
      // The centre is the raised enamel wordmark plate, not the tile ring.
      const fieldY = world && world.dims ? world.dims.FIELD_Y : 0.036;
      dice.roll({
        x: 0,
        z: -0.8,
        y: fieldY + 0.12 + 0.24,
        onLand: function () { startWalk(turn); }
      });
    } catch (error) {
      if (!turn.walking) turn.remaining = MISSING_DICE_DELAY;
    }
  }

  TURN.build = function (engineRef, worldRef, piecesRef, povRef, capRef) {
    cancelTurn();
    engine = engineRef;
    world = worldRef;
    pieces = piecesRef;
    pov = povRef;
    cap = capRef;
    return TURN;
  };

  TURN.play = function (beat, opts) {
    cancelTurn();
    if (!beat) return;
    opts = opts || DEFAULT_OPTIONS;

    const speaker = typeof beat.speaker === 'string' ? beat.speaker.toLowerCase().trim() : '';
    const token = pieces && pieces.tokens && pieces.tokens[SPEAKERS[speaker]];
    const highlight = beat.highlight;
    const target = Number.isFinite(highlight)
      ? ((Math.round(highlight) % TILE_COUNT) + TILE_COUNT) % TILE_COUNT
      : null;
    const canEnter = pov && typeof pov.enter === 'function';
    const canSet = cap && typeof cap.set === 'function';
    const canMove = token && typeof token.moveTo === 'function' &&
      Number.isFinite(token.tileIndex) && target !== null;
    const hopInPlace = !!canMove && target === token.tileIndex && beat.act !== 'title';
    const canWalk = !!canMove && (target !== token.tileIndex || hopInPlace);

    // The opening crane plays on a clear frame; the card is dealt as it lands.
    if (beat.act === 'title' && canEnter && canSet && typeof cap.hide === 'function' &&
        !opts.instant && !(engine && engine.reduce)) {
      cap.hide();
      pov.enter(beat, { instant: false, fromIndex: opts.fromIndex, deferWalk: true });
      pending = { beat: beat, hold: TITLE_CARD_DELAY };
      return;
    }

    if (!canWalk || !canEnter || !canSet || typeof cap.hide !== 'function' ||
        opts.instant || (engine && engine.reduce)) {
      if (canEnter) pov.enter(beat, Object.assign({}, opts, { deferWalk: !opts.instant && !(engine && engine.reduce) }));
      if (canSet) cap.set(beat, opts);
      return;
    }

    cap.hide();
    pov.enter(beat, { instant: false, fromIndex: opts.fromIndex, deferWalk: true });

    const turn = { beat: beat, token: token, target: target, walking: false,
      remaining: START_DELAY, hopInPlace: hopInPlace };
    pending = turn;
    const dice = window.DICE;
    if (ROLL_BEATS.has(beat.id) && dice && typeof dice.roll === 'function') {
      turn.rolled = true;
      if (pov.focusDice) pov.focusDice(true);
      rollDice(dice, turn);
    }
  };

  TURN.update = function (dt) {
    // Charged once the walk has actually begun, then released when it ends.
    if (followToken) {
      const moving = !!(followToken._mv && followToken._mv.path);
      if (moving) followArmed = true;
      if (followArmed && !moving) releaseFollow();
    }

    if (!pending) return;
    pending.age = (pending.age || 0) + dt;

    if (pending.hold !== undefined) {
      pending.hold -= dt;
      if (pending.hold > 0) return;
      const held = pending.beat;
      pending = null;
      cap.set(held, DEFAULT_OPTIONS);
      return;
    }

    if (!pending.walking) {
      pending.remaining -= dt;
      // No die, or a roll that never lands, still advances the turn.
      if (pending.remaining <= 0) startWalk(pending);
      return;
    }

    // The card starts lifting while the piece is on its last hop, so it is
    // settling just as the piece lands.
    pending.elapsed += dt;
    const tk = pending.token;
    const hopping = !!(tk && tk._mv && tk._mv.path);
    if (!hopping && pending.elapsed > 0.2) pending.landed += dt;
    const walk = pending.walkSeconds || 0;
    const lead = Math.max(walk - CARD_LEAD, walk * 0.6);
    const due = (pending.elapsed >= lead || pending.landed > 0.05) &&
      pending.age >= (pending.rolled ? CARD_AFTER_ROLL : 0);
    if (!due && pending.elapsed < walk + CARD_SAFETY) return;

    const beat = pending.beat;
    pending = null;
    cap.set(beat, DEFAULT_OPTIONS);
  };
})();
