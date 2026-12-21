import type { BattleKind, BattleSettings, CarriedRules } from "./types";

/**
 * What a skirmish pays the next week, in either game (PARAMS.campaign.skirmish.energy): below a
 * full clear's 3 when cleared, 1 when germs are still loose. Hoisted so the lung skirmish's
 * battle settings can read it without the skin game depending on the lung battle.
 */
const SKIRMISH_ENERGY = { cleared: 2, notCleared: 1 } as const;

/**
 * #87's rules, which both kinds play (ADR 0001: both kinds get every rule), with the spike's
 * starting values (the findings and decisions on #87), kept after Tracy's playtest (#98).
 * - vessels: the five on a die. Every tile is within 3 steps of one, no two touch, and the
 *   symmetric pattern is easy to learn.
 * - germPlacement: germs at least 2 steps from every vessel (3 left only 4 free tiles), and
 *   second groups at any edge tile as far (16 doors with these vessels).
 * - moveRange: 2, so where the swarms enter matters (placement decides about twice as often as
 *   at 3).
 * - bigGermSize: 3 (at 4, big germs only showed up after skipped doses).
 * - fightHeat: 1, the biology hook; 0, 1 and 2 measured the same.
 */
const RULES_87 = {
  vessels: [
    { x: 1, y: 1 },
    { x: 5, y: 1 },
    { x: 3, y: 3 },
    { x: 1, y: 5 },
    { x: 5, y: 5 },
  ],
  germPlacement: { mode: "varied", minVesselDistance: 2 },
  moveRange: 2,
  bigGermSize: 3,
  fightHeat: 1,
} as const satisfies Partial<BattleSettings>;

/** The carried rules turned off (#112): no breakout marks and the body never walls off. */
export const CARRIED_OFF = {
  breakoutAfter: 1,
  breakoutChance: 0,
  autoWallAfter: null,
} as const satisfies CarriedRules;

/**
 * The carried rules (#112), the same in both kinds (a lung skirmish carries nothing today, so they
 * stay idle there): the body walls a load off once a germ in it has been carried three turns, and
 * nothing breaks out. Measured on #112: breakouts (35% a telegraph after one carried turn) were too
 * rare and too cheap to change play, since medicine finishes most carried germs and the swarm
 * swallows a breakout straight back. Walling off after two turns cost the strong player 4-6 points
 * of clears, after four it hardly fires; three walls off in about one risky full battle in eight.
 */
export const CARRIED_ON = {
  breakoutAfter: 1,
  breakoutChance: 0,
  autoWallAfter: 3,
} as const satisfies CarriedRules;

/** Every tunable number in one place. Values marked placeholder are unused until their task lands. */
export const PARAMS = {
  boardWidth: 7,
  boardHeight: 7,
  swarmCount: 3,
  /**
   * Contained germs a swarm can hold (a count, not total size). 2 keeps the cap binding with
   * 3 swarms. A full swarm can still engulf leaky germs, which die instead of loading.
   */
  loadCap: 2,
  /** Moves lost per contained germ (from the battle settings' moveRange, never below minLoadedMoveRange). */
  loadedMovePenalty: 1,
  /** Load never slows a free swarm below this. */
  minLoadedMoveRange: 1,
  /**
   * Chance an engulfed sealed germ dies instead of loading (residual oxidase activity).
   * XL-like default; the debug panel overrides it per battle via BattleState.residualKillChance.
   */
  residualKillChance: 0.1,
  /**
   * Residual kill chance per CGD variant (the title's X-linked / autosomal recessive choice).
   * XL is the default above. The AR number is a working assumption, not clinical data: the clinician
   * handout notes say "low for XL, higher for AR, tunable per disease" (docs/specs/clinician-brief-nih.md,
   * 2.1), pending clinician review.
   */
  residualByVariant: { xl: 0.1, ar: 0.25 },
  maxGermSize: 4,
  /**
   * Per-kind intent behaviour. A germ of at least `actMinSize` acts (spreads, or spores if
   * its kind canSpore) with `actChance`, otherwise grows; at max size it always acts if it can.
   * `actCost` is subtracted from the parent's size when the action lands.
   */
  intents: {
    // Bacteria: fast and local. A fresh size-1 bud must grow once before it can spread, which is
    // the player's window; at size 2+ it usually spreads, so an ignored cluster fans out.
    strep: {
      growAmount: 1,
      actMinSize: 2,
      actChance: 0.6,
      actCost: 0,
      childSize: 1,
      sporeMinDistance: 0,
      sporeMaxDistance: 0,
    },
    // Mold: never spreads locally. It grows to 3, then throws a spore 3-4 tiles away and shrinks
    // by 1, so it pulses grow, spore, grow and its threat is a far tile the player must cover.
    aspergillus: {
      growAmount: 1,
      actMinSize: 3,
      actChance: 0.7,
      actCost: 1,
      childSize: 1,
      sporeMinDistance: 3,
      sporeMaxDistance: 4,
    },
    // Staph: a slow abscess. It grows to 3, then seeds a neighbour and shrinks by 1, so it never
    // fans out like strep, but every bud is sealed: engulfing only contains it.
    staph: {
      growAmount: 1,
      actMinSize: 3,
      actChance: 0.5,
      actCost: 1,
      childSize: 1,
      sporeMinDistance: 0,
      sporeMaxDistance: 0,
    },
    // Burkholderia: copies staph's numbers exactly (a slow sealed abscess); see clinician items 33 to 35.
    burkholderia: {
      growAmount: 1,
      actMinSize: 3,
      actChance: 0.5,
      actCost: 1,
      childSize: 1,
      sporeMinDistance: 0,
      sporeMaxDistance: 0,
    },
  },
  /**
   * Turns a swarm stays busy after the turn it walls off (it cannot move, engulf or wall off).
   * The wall-off turn itself is spent too, so walling costs the swarm two turns of action.
   */
  wallOffBusyTurns: 1,
  /**
   * Per-tile inflammation, an integer 0..maxInflammation, ticked once a turn after the germs
   * act. A tile rises by the sum of its causes, otherwise it decays:
   * - crowding: each swarm adds `crowdRise` to its tile per other swarm touching it (8
   *   neighbours, so diagonal counts). Three swarms in a clump heat the middle one by 2. The
   *   starting line (two tiles apart) does not crowd.
   * - load: a swarm carrying anything adds `loadRise` to its tile, so a loaded swarm that stands
   *   still heats up (1, 2, 3) while one that keeps moving leaves only 1s that fade.
   * - infection: each visible germ adds `germRise` to its own tile, so an ignored
   *   germ costs 0, 1, then 2 tissue a turn.
   * - granuloma: adds `granulomaRise` the turn it is walled, and its tile never decays below
   *   `granulomaInflammation`. Walling a load that was heating its tile costs about 1 tissue.
   * - fight (#93): a pair fight adds the battle settings' fightHeat to its germ's tile per swarm
   *   beyond the first. A lone engulf or a bite adds none.
   * Effects: a swarm starting its turn on a tile at `slowThreshold`+ loses `inflammationMovePenalty`
   * moves (never below minLoadedMoveRange); every tile drains `damagePerLevel` tissue health per
   * level above `damageThreshold` each tick. Germs never read inflammation, so the telegraph
   * stays exact.
   */
  maxInflammation: 3,
  inflammation: {
    crowdRise: 1,
    loadRise: 1,
    germRise: 1,
    granulomaRise: 1,
    granulomaInflammation: 1,
    decay: 1,
    slowThreshold: 2,
    inflammationMovePenalty: 1,
    damageThreshold: 1,
    damagePerLevel: 1,
  },
  /**
   * Each turn a swarm carries a sealed germ loaded on an earlier turn, it gets the residual
   * kill roll again (times this scale), so a carried load can still die. This is the only road to
   * "cleared" once a sealed germ is engulfed. Walled contents never roll: walling trades the
   * chance to clear for a free swarm. 1 = the same per-disease chance; 0 turns it off.
   */
  carriedKillScale: 1,
  /**
   * Medicine finishes what was swallowed: a carried roll's chance is the battle's residual chance
   * (times carriedKillScale) plus `medBonus` x the medication level (0..1), capped at 1. Full
   * meds add this much; skipped doses add nothing. Only carried rolls get it; the roll made at
   * the engulf itself stays the residual alone. No growth inside the cell in the beta.
   */
  carried: { medBonus: 0.25 },
  /**
   * Medication in battle (T10). Med level is 0..1 from adherence; the glow equals it.
   * - glowStallChance: the stall chance per visible germ per turn at a full glow. It scales
   *   linearly with the glow and is under 1, so meds slow germs but never stop them.
   * - chargeTiers: charges for a level, the first tier whose minLevel the level reaches. A full
   *   week of doses buys two antifungal charges (enough to finish a mold and its spore without
   *   dice) and an antibacterial; a few missed doses leave one antifungal, which only buys time;
   *   under 0.4, none. Tuned in battle/balance.test.ts.
   * - doctorStrongCharges: strong charges a doctor visit adds (it also reveals hidden germs).
   * - chargeMaxSize: the biggest germ (on the board or carried) an antibacterial or antifungal
   *   charge kills. A mold at spore size is too big until it spores (and shrinks), so "wait and
   *   charge it" competes with "engulf it now". strongMaxSize is the same for the doctor's charge.
   */
  meds: {
    glowStallChance: 0.3,
    chargeMaxSize: 2,
    strongMaxSize: 4,
    chargeTiers: [
      { minLevel: 0.8, antibacterial: 1, antifungal: 2 },
      { minLevel: 0.4, antibacterial: 0, antifungal: 1 },
      { minLevel: 0, antibacterial: 0, antifungal: 0 },
    ],
    doctorStrongCharges: 1,
  },
  /**
   * Battle setup from a Loadout (T9). Exposures and reservoirs without a tile take the first free
   * tile of their list. Exposures arrive from the far half; reservoirs sit mid-board, two rows
   * from the swarms' start line so no token starts next to a swarm. At most `maxReservoirs`
   * carried reservoirs start a battle (the plan's snowball cap).
   */
  setup: {
    swarmStarts: [
      { x: 1, y: 6 },
      { x: 3, y: 6 },
      { x: 5, y: 6 },
    ],
    /**
     * Doors: where exposures and skirmish threats enter, on the far edge (row 0 or the side
     * columns, rows 0-2). Each is 5+ steps from every swarm start, one more than a swarm can
     * move (3) and engulf (1) in a turn, so nothing can be touched on turn 1 and first contact is
     * on turn 2. Exposures without a card tile take the first free door. With varied germ
     * placement (#87) the battle uses doors on every edge instead (battle/germStarts.ts).
     */
    doors: [
      { x: 1, y: 0 },
      { x: 5, y: 0 },
      { x: 3, y: 0 },
      { x: 6, y: 2 },
      { x: 0, y: 2 },
      { x: 3, y: 1 },
      { x: 0, y: 1 },
      { x: 6, y: 1 },
    ],
    reservoirTiles: [
      { x: 2, y: 4 },
      { x: 4, y: 3 },
      { x: 0, y: 3 },
      { x: 6, y: 2 },
    ],
    maxReservoirs: 2,
    /**
     * Mixed with the battle's seed into the stream varied germ placement (#87) draws from, so
     * the battle's own rolls (telegraph, kill rolls) are the same with it on or off.
     */
    variedPlacementSalt: 0x2545f491,
  },
  /**
   * Battle settings per kind (BattleSettings, docs/adr/0001-lung-skirmish-is-a-scaled-full-battle.md).
   * Both kinds play the same rules; what differs is a setting here, never a code path. Read them
   * with battleSettings(kind).
   * - maxTurns: the battle ends after this many turns, or sooner on "all clear" (no visible germ
   *   left) or at the backup line (outcome.backupTissueHealth). A loadout may only shorten it.
   * - threats: where the germs come from. A full battle fights the week's exposures. A skirmish
   *   is the always-on patrol: `min`..`max` leaky `kind` of `size` on distinct `tiles` (count and
   *   tiles rolled from the week-end life rng). No sealed threat (it could only load or carry).
   * - waves (arrivals, battle-depth slice 2): the first `onBoard` threats start on the board and
   *   the rest arrive `delay` turns in (turn 1 + delay) at their own tile; the first
   *   `secondGroups` threats on the board each also send a second group `delay` turns in, of
   *   size threat size - `sizeDrop` (at least 1), to a free door from setup.doors. A full battle
   *   starts every exposure on the board and sends up to 4 second groups; a skirmish starts 2
   *   strep and the rest arrive early enough to be fought inside its 4 turns. Tuned with the
   *   survey in sim/battleDepth.balance.test.ts.
   * - digestTurns: a swarm that engulfs a germ (leaky or sealed) stays busy this many turns after
   *   the engulf turn, as it does after walling off. 1 in a skirmish, so three swarms cannot sweep
   *   three germs in one pass and each kill is a commitment; 0 in a full battle, which keeps
   *   engulfing free (decided in #83: with #87's rules, 1 here made full battles harder for every
   *   player and broke the risky, skipMeds and riskyNoDoctor targets; the numbers are on #83).
   *   Blocking a spread by standing on its target stays free.
   * - missedDoseGrowth: how the doses missed in the med window (Loadout.load) grow the germs.
   *   Reservoirs never grow, and no germ grows past maxGermSize. `everyGerm`: each missed dose
   *   makes every exposure and arrival one size bigger (the battle carries the count on
   *   `missedDoses`). `oneGermPerDose`: each missed dose makes one germ one size bigger, arrivals
   *   first (in turn order), then the germs on the board at the start. A skirmish's threats are
   *   all size-1 strep, and size 2 is where strep spreads on its first turn, so growing them all
   *   made a single missed dose a cliff (#80). With 2 arrivals only a third missed dose (the med
   *   window's most) reaches a starting strep; with 3, none does.
   * - reservoirs: whether the week's carried reservoirs start on the board. A skirmish leaves
   *   them off, so it never creates or touches a reservoir; they carry on as they are.
   * - doctorVisit: whether the week's doctor visit reveals hidden germs and adds strong charges.
   * - energy: handed to the life phase per grade (T13). A skirmish is cleared or not, so its
   *   battle pays PARAMS.campaign.skirmish.energy, contained and neededBackup both as notCleared.
   * - moveRange: steps a free swarm can move per turn (2, RULES_87). Load (T5) and inflammation
   *   (T7) cut it further, never below PARAMS.minLoadedMoveRange.
   * - vessels, germPlacement, moveRange, bigGermSize, fightHeat: #87's rules (placement, varied
   *   germ starts, big germs and pairs, fight heat), the same in both kinds (RULES_87).
   * - placementExtraTurns: turns added when placement is on. A skirmish gets a fifth: at move
   *   range 2 in four turns the strong player cleared 93% (#87 decisions, target 95%+).
   * - carried, wallOffOrder (#112): granulomas form when the body walls a load off on its own
   *   (CARRIED_ON), and the player never orders it. The wall-off order never paid (the #112
   *   measurement: the strong player did as well without it), so it is off in both kinds.
   */
  battle: {
    full: {
      maxTurns: 6,
      threats: { from: "week" },
      waves: { onBoard: "all", delay: 3, secondGroups: 4, sizeDrop: 1 },
      digestTurns: 0,
      missedDoseGrowth: "everyGerm",
      reservoirs: true,
      doctorVisit: true,
      energy: { cleared: 3, contained: 2, neededBackup: 1 },
      ...RULES_87,
      placementExtraTurns: 0,
      carried: CARRIED_ON,
      wallOffOrder: false,
    },
    skirmish: {
      maxTurns: 4,
      /** 4-5 strep, more than the three swarms can answer at once (#79; was 2-3). */
      threats: {
        from: "patrol",
        min: 4,
        max: 5,
        kind: "strep",
        size: 1,
        tiles: [
          { x: 1, y: 0 },
          { x: 5, y: 0 },
          { x: 3, y: 1 },
          { x: 0, y: 2 },
          { x: 6, y: 2 },
          { x: 3, y: 0 },
        ],
      },
      waves: { onBoard: 2, delay: 2, secondGroups: 0, sizeDrop: 1 },
      digestTurns: 1,
      missedDoseGrowth: "oneGermPerDose",
      reservoirs: false,
      doctorVisit: false,
      energy: {
        cleared: SKIRMISH_ENERGY.cleared,
        contained: SKIRMISH_ENERGY.notCleared,
        neededBackup: SKIRMISH_ENERGY.notCleared,
      },
      ...RULES_87,
      placementExtraTurns: 1,
      carried: CARRIED_ON,
      wallOffOrder: false,
    },
  } satisfies Record<BattleKind, BattleSettings>,
  maxTissueHealth: 20,
  outcome: {
    /**
     * At or below this tissue health backup arrives at once: the battle ends and the grade is
     * neededBackup whatever else is true. Half of 20:
     * a do-nothing battle loses all 20; careful play typically ends at 16-17.
     */
    backupTissueHealth: 10,
  },
  /**
   * The life phase (T11): three days of two slots (day, evening) and four offered activities, each
   * played at most once, in its own or its smarter version. An empty slot is rest.
   * - goalTarget: points that fill the goal meter. The all-smarter week scores 12 (all four
   *   activities, the sleepover included), one short, so reaching it takes a risky activity or a better
   *   arrangement; the all-risky week scores 14.
   * - Energy (game-only, labelled as such): activities cost it when their day ends, rest refunds
   *   `restEnergy`. The plan's running balance may never
   *   go below 0, so a low-energy week has to rest a slot it would have filled. What is left
   *   carries into the Loadout (the battle ignores it) and on into the next week (T13). A first week
   *   starts at `startEnergy`: all four activities cost 6, two rests refund 2, which leaves exactly 1
   *   for the meds.
   * - meds.window: the med level is the share of doses taken over the last `window` days (pre-week
   *   days count as taken). With 3, one miss in the week gives 0.67 at battle time (one antifungal
   *   charge instead of 1 + 2), two give 0.33 (no charges), and a miss leaves the window three days
   *   later, so the glow dims for as long as the dose would have lasted.
   * - activities: tuning per activity. `chance` is the honest landing odds of the activity's exposure, rolled
   *   once when its day ends; when it lands it brings `count` germs of `size`, entering at the
   *   first free tile of `at` (then PARAMS.setup.doors). Risky versions pay more points
   *   than their smarter versions. Tuned in life/balance.test.ts. The lake brings one strep and
   *   one staph (activities.ts lists the kinds), so only the antibacterial charge of a full week kills
   *   its sealed half. The yard's mold arrives at size 2, inside chargeMaxSize, so each charge tier
   *   counts on the risky week: full meds kill both sealed exposures with charges, one miss (one
   *   antifungal) still kills the mold, two misses leave both to the swarms.
   * - battleSeedSalt: mixed with the life seed and week into the battle seed, so the same seed and
   *   week always fight with the same battle dice whatever was played.
   */
  life: {
    days: 3,
    slotsPerDay: 2,
    goalTarget: 13,
    startEnergy: 5,
    maxEnergy: 6,
    restEnergy: 1,
    meds: {
      window: 3,
      /**
       * Chance a dose slips, by what disrupted the routine; each is rolled once per seed, week and
       * day when the day is played, never shown beforehand. `lateNight`: that evening's meds.
       * `sleepover`: the meds are left behind, so the next morning's dose is missed.
       */
      slip: { lateNight: 0.5, sleepover: 0.3 },
    },
    /**
     * The numbers of the week's life events (words live in sim/life/events.ts). Days are 0-based,
     * slots 0 = day and 1 = evening. `blocks`: slots the event takes. `energy`: a change to that
     * day's starting energy. `slip`: that day's meds slip with `chance` unless `restSlot` is rest.
     */
    events: {
      examReview: { blocks: [{ day: 2, slot: 0 }], energy: null, slip: null },
      stomachBug: {
        blocks: [],
        energy: { day: 1, delta: -1 },
        slip: { day: 1, chance: 0.5, restSlot: 0 },
      },
      familyDinner: { blocks: [{ day: 0, slot: 1 }], energy: null, slip: null },
      busyNight: {
        blocks: [],
        energy: null,
        slip: { day: 1, chance: 0.3, restSlot: 1 },
      },
    },
    activities: {
      yard: {
        points: 4,
        energy: 2,
        chance: 0.45,
        size: 2,
        count: 1,
        at: [{ x: 5, y: 0 }],
      },
      yardIndoor: {
        points: 3,
        energy: 2,
        chance: 0.1,
        size: 1,
        count: 1,
        at: [{ x: 5, y: 0 }],
      },
      lake: {
        points: 5,
        energy: 2,
        chance: 0.45,
        size: 2,
        count: 2,
        at: [
          { x: 1, y: 0 },
          { x: 3, y: 0 },
        ],
      },
      beach: {
        points: 4,
        energy: 2,
        chance: 0.15,
        size: 1,
        count: 1,
        at: [{ x: 1, y: 0 }],
      },
      band: {
        points: 2,
        energy: 1,
        chance: 0.05,
        size: 1,
        count: 1,
        at: [{ x: 6, y: 2 }],
      },
      sleepover: {
        points: 3,
        energy: 1,
        chance: 0.1,
        size: 1,
        count: 1,
        at: [{ x: 0, y: 2 }],
      },
      /** Evening only; a late night, so its day's meds may slip (meds.slip.lateNight). */
      game: {
        points: 3,
        energy: 1,
        chance: 0.05,
        size: 1,
        count: 1,
        at: [{ x: 6, y: 1 }],
      },
      /** Same evening, home by 11: no late night, so no slip. Same landing odds as band. */
      gameEarly: {
        points: 2,
        energy: 1,
        chance: 0.05,
        size: 1,
        count: 1,
        at: [{ x: 6, y: 1 }],
      },
      /**
       * Week 2 hazards, tuned in life/balance.test.ts and campaign.balance.test.ts. Each costs 2
       * energy (the trip 4), so a week holds three activities: the all-smarter week tops out at 12 points
       * and the best plan takes one risky activity. The smarter versions' odds are low so the best
       * plan rarely carries a reservoir out of the last week.
       */
      wood: {
        points: 4,
        energy: 2,
        chance: 0.4,
        size: 2,
        count: 2,
        at: [
          { x: 5, y: 0 },
          { x: 3, y: 0 },
        ],
      },
      woodDry: {
        points: 3,
        energy: 2,
        chance: 0.02,
        size: 1,
        count: 1,
        at: [{ x: 5, y: 0 }],
      },
      crawl: {
        points: 4,
        energy: 2,
        chance: 0.35,
        size: 2,
        count: 2,
        at: [
          { x: 1, y: 0 },
          { x: 0, y: 2 },
        ],
      },
      crawlRake: {
        points: 3,
        energy: 2,
        chance: 0.02,
        size: 1,
        count: 1,
        at: [{ x: 1, y: 0 }],
      },
      flytrap: {
        points: 4,
        energy: 2,
        chance: 0.2,
        size: 2,
        count: 1,
        at: [{ x: 3, y: 0 }],
      },
      flytrapGarage: {
        points: 3,
        energy: 2,
        chance: 0.02,
        size: 1,
        count: 1,
        at: [{ x: 3, y: 0 }],
      },
      /** The senior class trip: day 3's evening only. The best-paying and riskiest activity of week 2. */
      trip: {
        points: 7,
        energy: 4,
        chance: 0.45,
        size: 2,
        count: 2,
        at: [
          { x: 6, y: 2 },
          { x: 6, y: 1 },
        ],
      },
      tripPlan: {
        points: 6,
        energy: 4,
        chance: 0.02,
        size: 1,
        count: 1,
        at: [{ x: 6, y: 2 }],
      },
      /** Only offered once a symptom shows; its energy is set by PARAMS.campaign.doctor. */
      doctor: {
        points: 0,
        energy: 0,
        chance: 0,
        size: 1,
        count: 0,
        at: [],
      },
      /** Rest: brings nothing in; its energy is -restEnergy (see activityDef). */
      rest: {
        points: 0,
        energy: 0,
        chance: 0,
        size: 1,
        count: 0,
        at: [],
      },
    },
    battleSeedSalt: 0x5bd1e995,
  },
  /**
   * The campaign (T13): life week, a battle (full or skirmish), the outcome, then the next week.
   * - cycles: weeks in a campaign.
   * - carry: at the carry, unkilled sealed germs (swarm loads, granuloma contents, hidden
   *   tokens) become reservoirs. Biggest first (ties keep load, granuloma, hidden order), at most
   *   `maxReservoirs` are kept and the rest are dropped (the body clears the small stuff), and each
   *   is cut to `maxSize`: a reservoir is a smouldering remnant, not a full infection. Free
   *   germs never carry: "needed backup" means help arrived and dealt with them.
   * - energy: next week starts with what was left + `weekRecovery` + the outcome's energy
   *   (the battle kind's PARAMS.battle energy), capped at life.maxEnergy.
   * - skirmish: the body is always on patrol. A week with no exposure, no reservoir turning active and no doctor
   *   finding still ends in a short battle, set by PARAMS.battle.skirmish. Loose germs at the end
   *   open the next week with a flavor aftermath (worn out, or a spot flaring up) that takes
   *   `aftermathEnergy` energy. `energy` is what a skirmish pays in either game, cleared or
   *   notCleared; the lung skirmish's battle settings read it. The aftermath is not a symptom: it never brings the doctor.
   * - symptoms: each carried reservoir surfaces on the morning of day `earlyDay` if its size is at
   *   least `earlySize`, else on day `lateDay`, as a low fever (mold) or a sore spot (bacteria).
   *   Carrying a total size of `tiredTotal`+ also starts the week tired: `tiredEnergy` less energy.
   *   With chance `viralChance` a week also brings a viral low fever on a rolled day (unless a
   *   reservoir fever is already due), so a fever is never proof of a reservoir, nor of nothing.
   * - growth: an untreated reservoir grows by `growth` at the end of its early window (the day
   *   its symptom shows + doctor.earlyDays). A doctor visit by then stops it.
   * - active: at each day end a reservoir that is not yet active turns active with chance
   *   `active.perDay` * (day + 1) + `active.perSize` * (size - 1), until the doctor is seen. A reservoir
   *   turning active makes a full battle due and that token starts visible; the others start hidden. A week
   *   with no exposure, no reservoir turning active and no doctor finding skirmishes, and its reservoirs carry on
   *   (grown).
   * - doctor: the doctor visit comes into the offer with the first symptom and takes a slot. Within
   *   `earlyDays` of that symptom it is early and costs `earlyEnergy` (-1: as restful as the rest
   *   it replaces, so an early visit costs only the slot); later it costs `lateEnergy` and the
   *   reservoir has grown meanwhile. Either way it reveals every token, adds
   *   PARAMS.meds.doctorStrongCharges strong charges and makes the battle due, so the reservoir is
   *   fought on the player's terms. With no reservoir the fever was viral: the visit gives back
   *   `viralRefund` more energy (reassurance), so checking a fever never costs more than resting.
   * - weekRecovery is 4 so a contained week (2) still starts the next one at the 6 cap, where the
   *   full offer plus an early visit fits; a backup week (1) starts at 5 and has to drop an activity.
   */
  campaign: {
    cycles: 2,
    carry: { maxReservoirs: 2, maxSize: 2 },
    weekRecovery: 4,
    skirmish: {
      energy: SKIRMISH_ENERGY,
      aftermathEnergy: 1,
      /**
       * The lung skirmish's median tissue loss per grade for players who try (#81). The skin game
       * has no tissue, so a skin skirmish records these as a stand-in and scores like a lung one.
       * Measured with 4-5 strep, the digest turn and one bigger strep per missed dose (seeds 1 to
       * 400, home, smarter and skipMeds weeks): the thoughtful player loses a median of 0 in a
       * cleared skirmish and 3 in a lost one; attacking the nearest germ also loses a median of 3
       * when it loses. Zero orders lose a median of 15, but a skin skirmish takes at least one move.
       * (With 2-3 strep it was 7, measured with zero orders, when trying players never lost.)
       */
      skinTissueStandIn: { cleared: 0, notCleared: 3 },
    },
    symptoms: {
      earlySize: 2,
      earlyDay: 0,
      lateDay: 1,
      tiredTotal: 3,
      tiredEnergy: 1,
      viralChance: 0.25,
    },
    growth: 1,
    active: { perDay: 0.12, perSize: 0.08 },
    doctor: { earlyDays: 1, earlyEnergy: -1, lateEnergy: 1, viralRefund: 1 },
    bodySalt: 0x27d4eb2f,
    /** Mixed into the per-activity exposure dice (seed + week + activity). */
    diceSalt: 0x7f4a7c15,
    /** Mixed into the week's event draw (seed + week); the draw never touches the other dice. */
    eventSalt: 0x2c1b3c6d,
    weekSalt: 0x165667b1,
  },
  /**
   * Score (B1a, docs/specs/b1a-design.md section 1). Two parts per week, never negative, nothing
   * subtracted. Choices (no luck): `perPoint` per life point, `perDodgedPercent` per percentage
   * point of landing chance a smarter activity avoids against its base activity (the numbers printed on
   * the card faces, rounded per activity), `perDose` per dose the plan keeps safe ("Routine kept": a day
   * counts one minus its slip chance), `goal` for meeting the life-points goal, and `doctorVisited` for seeing the doctor when
   * a symptom showed (a viral visit pays the same, so checking a fever is never wasted). Outcome
   * (luck plays a part): `perTissue` per tissue health kept, the
   * fight by result (`fight` by grade for a full battle, `skirmish` cleared or notCleared),
   * and `carryClear` minus `perCarried` per reservoir carried on. Bump `version` whenever a
   * weight or tuning that moves the measured ranges changes, so best scores stay comparable.
   */
  score: {
    version: 6,
    perPoint: 10,
    perDodgedPercent: 0.7,
    goal: 40,
    perDose: 30,
    doctorVisited: { early: 20, late: 10 },
    perTissue: 2,
    fight: { cleared: 40, contained: 20, neededBackup: 10 },
    skirmish: { cleared: 40, notCleared: 20 },
    carryClear: 20,
    perCarried: 10,
  },
  /**
   * Difficulty (difficulty.ts): what each level takes off the standard numbers. Standard takes
   * nothing. `startEnergyLess` comes off the first week's energy (PARAMS.life.startEnergy),
   * `weekRecoveryLess` off PARAMS.campaign.weekRecovery, `fullTurnsLess` off the full fight's
   * turns (a skirmish keeps its own). Nothing clamps startEnergy - startEnergyLess; a test in
   * difficulty.test.ts keeps it at 1 or more.
   * - harder's weekRecoveryLess is 0: measured at 1 (Task 2, 300 smart campaigns), week-2 energy
   *   spread over 4, 5 and 6, which left 46% of week 2s identical to standard and 3.7% (energy 4)
   *   with no winning plan under three events. The lever could return with a floor on the
   *   minimum week-2 energy.
   */
  difficulty: {
    standard: { startEnergyLess: 0, weekRecoveryLess: 0, fullTurnsLess: 0 },
    harder: { startEnergyLess: 1, weekRecoveryLess: 0, fullTurnsLess: 1 },
  },
  defaultSeed: 1,
} as const;

/** Whether these settings open the battle with placement (#87): vessels are set. */
export const placementOn = (s: BattleSettings): boolean => s.vessels !== null;

/** The most turns a battle with these settings plays: placement on adds placementExtraTurns. */
export const turnLimit = (s: BattleSettings): number =>
  s.maxTurns + (placementOn(s) ? s.placementExtraTurns : 0);

/**
 * A battle kind's settings (PARAMS.battle). A battle is built from these and carries them; battle
 * code reads the battle's own settings, never the kind.
 */
export const battleSettings = (kind: BattleKind): BattleSettings => ({
  ...PARAMS.battle[kind],
});
