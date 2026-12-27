import * as THREE from "three";
import { createBoardView } from "../render/boardView";
import { createFxView } from "../render/fxView";
import { createGranulomaView } from "../render/granulomaView";
import { createOrderView } from "../render/orderView";
import { createGermView } from "../render/germView";
import type { Playback } from "../render/playback";
import { clientToNdc, hitPlane } from "../render/launch";
import { createPlaybackView } from "../render/playbackView";
import { createSwarmView } from "../render/swarmView";
import { createTelegraphView } from "../render/telegraphView";
import { createGlowView } from "../render/glowView";
import { battleFromLoadout } from "../sim/battle/setup";
import { placementOn } from "../sim/params";
import {
  DEFAULT_SCENARIO,
  defaultSeedFor,
  isScenarioName,
} from "../sim/scenarios";
import { battleStatus } from "../sim/battle/outcome";
import { anyWallsOffNow } from "../sim/battle/carried";
import { GERM_KINDS, type GermKindId } from "../sim/germs";
import { sameCoord } from "../sim/board";
import { setItalicText } from "../ui/italics";
import { createBoardStop, focusLost } from "../ui/boardStop";
import { lastInputWasKey, onInputChange } from "../ui/lastInput";
import { onBoardFreed } from "../ui/modal";
import {
  arrowCursor,
  firstInReadingOrder,
  isArrow,
  jumpTile,
  openingTile,
  type BoardCursor,
} from "./boardCursor";

const GERM_ORDER = Object.keys(GERM_KINDS) as GermKindId[];
import type {
  BattleState,
  ChargeKind,
  ChargeOrder,
  Coord,
  Order,
  SwarmId,
} from "../sim/types";
import type { Screen, ScreenEnv } from "./screen";
import { battleDueReasons } from "../sim/life/calendar";
import { createBroughtStrip } from "../ui/broughtStrip";
import { createProbe } from "../ui/probe";
import {
  broughtItems,
  probeDue,
  reasonText,
  SKIRMISH_HEADING,
} from "./campaignModel";
import { settings, type Run } from "./run";
import { sessionOptions } from "./sessionOptions";
import { createScreenShell, runMenuActions } from "./screenShell";
import { createDebugPanel } from "../ui/debugPanel";
import { facilitator } from "./facilitator";
import { battleHelpLines, createHelp } from "../ui/help";
import { createHud } from "../ui/hud";
import { createMenu } from "../ui/menu";
import {
  compareRows,
  partAReadings,
  partAResult,
  partAStoryCard,
  partBSummary,
  readingsBlock,
  SKIPPED_LINE,
  STORY_SHOW,
  type PartAReadings,
  FIGHT_LABEL,
  type TutorialPart,
} from "./tutorialModel";
import { incomingKey, nextArrival } from "./arrivalModel";
import { menuItems, whereLines } from "./gameMenuModel";
import { arcById, type ArcId, type VariantId } from "./arcs";
import { createStatusStrip } from "../ui/statusStrip";
import { createCoachBubble } from "../ui/coachBubble";
import {
  advanceCoach,
  canRepeat,
  closeMark,
  coachMode,
  repeatMark,
  shownMark,
  startFight,
  type CoachInput,
  type CoachMark,
} from "./coachModel";
import { weekChoices } from "../sim/score";
import { skirmishFromBattle } from "../sim/skirmish";
import { outcomeExtraFor } from "./outcomeExtra";
import { battleStatusModel, type BattleStatusInput } from "./battleModel";
import { createOutcomeOverlay, OUTCOME_BUTTONS } from "../ui/outcome";
import { chargeOrderTarget } from "./controller";
import { createBattleStages, type StageView } from "./battleStages";
import {
  busyHint,
  endTurnHint,
  forecastLine,
  heatKey,
  orderCount,
  risingCounts,
  waitingHint,
  wallOffLines,
} from "./info";
import { placementHint } from "./placementModel";
import {
  loadoutFor,
  parseLoadoutParams,
  writeLoadoutParams,
  type LoadoutOptions,
} from "./loadoutOptions";

/** Height above the board of the plane a pill starts on (the sight line through Zoreo's mouth meets it). */
const PILL_START_Y = 1.6;

/** How resolveTurn plays: one turn (Play Turn), Skip ahead (#101) or a play-out (#103). */
type PlayMode = "play" | "skip" | "playOut";

/** The battle screen: the board canvas, the orders panel and the turn controls. */
export function mountBattle(
  env: ScreenEnv,
  given?: BattleState,
  run?: Run,
  /** An arc's single battle: where "Next" goes once the fight is over. */
  arcEnd?: {
    readonly label: string;
    readonly onDone: () => void;
    readonly arc: ArcId;
    readonly variant: VariantId;
    /** Arc 1: which part this is. Part A ends on a story card, not the outcome card. */
    readonly part?: TutorialPart;
    /** Arc 1, part B: what part A ended on (kept in memory by the runner), absent if skipped. */
    readonly before?: PartAReadings;
    /** Arc 1, part A: told its readings when the fight ends, for part B's table. */
    readonly onReadings?: (readings: PartAReadings) => void;
  },
): Screen {
  // In a campaign the Campaign owns the battle; the controller plays it and hands it back.
  const start = run ? (run.campaign().battle ?? undefined) : given;
  const { canvas, camera, root: scene, ui, panels } = env;

  // Arc 1 teaches less: no first-time How to play, no wall off, a quieter side panel and outcome.
  const tutorial = arcEnd?.part !== undefined;
  if (arcEnd?.part) setItalicText(panels.fightLabel, FIGHT_LABEL[arcEnd.part]);
  const params = new URLSearchParams(window.location.search);
  const requested = params.get("scenario") ?? DEFAULT_SCENARIO;
  if (!isScenarioName(requested)) {
    console.warn(
      `Unknown scenario "${requested}", using "${DEFAULT_SCENARIO}"`,
    );
  }
  const seedParam = params.get("seed");
  const seed = seedParam === null ? undefined : Number(seedParam);
  if (seed !== undefined && !Number.isFinite(seed)) {
    console.warn(`Invalid seed "${seedParam}", using the default`);
  }
  const scenarioName = isScenarioName(requested) ? requested : DEFAULT_SCENARIO;
  let validSeed =
    seed !== undefined && Number.isFinite(seed) ? seed : undefined;
  let loadoutOptions: LoadoutOptions = parseLoadoutParams(params);
  const load = () =>
    start ??
    battleFromLoadout(
      loadoutFor(
        scenarioName,
        validSeed ?? defaultSeedFor(scenarioName),
        loadoutOptions,
      ),
    );

  const motionQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
  // The board cursor, and what the next settleFocus has to do: a fight opened, or a turn has played.
  let cursor: BoardCursor = { at: { x: 0, y: 0 }, shown: false };
  let opening = true;
  let turnPlayed = false;
  // Each start of the fight (mounting, or starting it over) is a new fight for the coach.
  const stages = createBattleStages(
    () => {
      opening = true;
      env.coach.set(startFight(env.coach.get()));
      return load();
    },
    () => refresh(),
    {
      reducedMotion: motionQuery.matches,
      walls: !tutorial,
    },
  );
  // The fight's controller, once its swarms are on the board (null while they are placed).
  const battle = () => stages.battle();
  // Whichever stage is on: the board, the selection, taps and the info card.
  const active = () => stages.active();
  const state = active().state();

  const { board } = state;
  const view = createBoardView(scene, state);
  const glowView = createGlowView(scene, {
    width: board.width,
    depth: board.height,
  });
  const germView = createGermView(scene, view.tilePosition);
  const granulomaView = createGranulomaView(scene, view.tilePosition);
  const swarmView = createSwarmView(scene, view.tilePosition);
  const telegraphView = createTelegraphView(scene, view.tilePosition);
  const orderView = createOrderView(scene, view.tilePosition);
  const fxView = createFxView(scene);
  const playbackView = createPlaybackView({
    board: view,
    swarms: swarmView,
    germs: germView,
    granulomas: granulomaView,
    fx: fxView,
    tilePosition: view.tilePosition,
    launch: () => {
      const m = env.mouth?.();
      const ndc = m && clientToNdc(m.x, m.y, canvas.getBoundingClientRect());
      if (!ndc) return null;
      camera.updateMatrixWorld();
      const dir = new THREE.Vector3(ndc.x, ndc.y, 0.5)
        .unproject(camera)
        .sub(camera.position)
        .normalize();
      const hit = hitPlane(camera.position, dir, PILL_START_Y);
      return hit && new THREE.Vector3(hit.x, hit.y, hit.z);
    },
  });
  const help = createHelp(ui, {
    lines: () => battleHelpLines(active().state().settings),
  });
  // The debug standalone battle has no title to go back to, so no menu.
  const inPlay = run
    ? {
        arc: run.arc,
        variant: run.variant,
        week: {
          cycle: run.campaign().cycle,
          cycles: run.campaign().cycles,
        },
      }
    : arcEnd;
  // Escape and the shortcuts leave a text field alone (the debug panel's inputs).
  const typing = () => {
    const t = document.activeElement;
    return !!t && ["INPUT", "SELECT", "TEXTAREA"].includes(t.tagName);
  };
  const shell = createScreenShell(env, run ?? null, {
    menu: inPlay
      ? {
          where: whereLines(
            arcEnd?.part && !run ? { ...inPlay, part: arcEnd.part } : inPlay,
          ),
          arc: inPlay.arc,
          items: () =>
            menuItems({
              arc: inPlay.arc,
              screen: "battle",
              fightOver: battle()?.over() ?? false,
            }),
          // Switching the coach shows or hides the bubble at once.
          onCoachChange: () => refresh(),
          on: {
            help: () => help.open(),
            restartFight: () => restartFight(),
            // Leaving: the held run restarts this fight at turn 1 on Continue; the log says so.
            ...runMenuActions(env, run ?? null, inPlay.variant),
          },
        }
      : null,
    // A finished fight's card handles its own Escape, so the menu waits for its button then.
    otherOpen: () => outcomeShown || probe.isOpen() || typing(),
    pick: () =>
      active().selected() !== null ||
      (battle()
        ?.charges()
        .some((c) => c.selected) ??
        false),
    helpOpen: () => help.isOpen(),
    closeHelp: () => help.close(),
    blocked: () => probe.isOpen(),
    onPickCancel: () => active().select(null),
    // Clear a selected swarm or charge under the outcome card too; but not while help or a probe is
    // open, or in a text field.
    onOther: () => {
      if (help.isOpen() || probe.isOpen() || typing()) return;
      active().select(null);
    },
  });
  motionQuery.addEventListener(
    "change",
    (e) => stages.setReducedMotion(e.matches),
    { signal: shell.signal },
  );
  // Disposed in reverse: the views last in, the menu, help and the strips first out.
  shell.own(view);
  shell.own(glowView);
  shell.own(germView);
  shell.own(granulomaView);
  shell.own(swarmView);
  shell.own(telegraphView);
  shell.own(orderView);
  shell.own(fxView);
  shell.own(playbackView);
  shell.own(help);
  // The coach runs in every fight; its state is the app's, so a mark seen once stays gone for the
  // session, across fights, arcs and starting a fight over.
  const coachBubble = createCoachBubble(
    panels.coach,
    (byKeyboard) => {
      env.coach.set(closeMark(env.coach.get(), coachInput(stages.view())));
      refresh();
      if (byKeyboard) focusBoard();
    },
    () => env.mouth?.() ?? null,
  );
  /** Zoreo is tapped: his last mark opens again (#121). */
  const repeatLast = (byKeyboard: boolean) => {
    env.coach.set(repeatMark(env.coach.get(), coachInput(stages.view())));
    refresh();
    if (byKeyboard) coachBubble.focus();
  };
  const coachPointer = window.matchMedia("(pointer: coarse)");
  const coachInput = (v: StageView): CoachInput => ({
    battle: active().state(),
    ui: {
      orders: v.orders,
      selected: active().selected(),
      charge: v.charges.find((c) => c.selected)?.charge ?? null,
      chargeOrder: v.chargeOrder,
    },
    mode: coachMode(v.playback !== null && !v.playback.done, v.over, v.placing),
    events: v.playedEvents,
    pointer: lastInputWasKey() ? "key" : coachPointer.matches ? "tap" : "click",
    wallOffOffered: !tutorial,
    unplaced: v.unplaced,
  });
  const status = createStatusStrip(panels.status);
  let statusIn: BattleStatusInput | null = null;
  let shownTissue = -1;
  const showStatus = (input: BattleStatusInput) => {
    statusIn = input;
    shownTissue = input.tissue;
    status.update(battleStatusModel(input));
  };
  const hud = createHud(
    panels,
    {
      onHelp: () => help.open(),
      onEndTurn: () => endTurn(),
      onSkipAhead: () => skipAhead(),
      onSkip: () => {
        const b = battle();
        if (b?.mode() === "playback") {
          if (turnLog) turnLog.skipped = true;
          run?.ui("skip", `turn ${shownTurn()}`);
        }
        b?.skip();
      },
      onReplay: () => {
        const b = battle();
        if (b?.canReplay()) {
          if (turnLog) turnLog.replays++;
          run?.ui("replay", `turn ${shownTurn()}`);
        }
        b?.replay();
      },
      onSpeed: (speed) => battle()?.setSpeed(speed),
      // The debug battle keeps Reset in its bar; arc play has Start this fight over in the menu.
      onReset: shell.menu ? undefined : () => stages.reset(),
      onSelect: (id) => {
        active().select(id);
        toSwarm(id);
      },
      onWallOff: () => battle()?.wallOff(),
      onPickCharge: (charge) => {
        battle()?.pickCharge(charge as ChargeKind);
        toChargeTarget();
      },
      onClearChargeOrder: () => battle()?.clearChargeOrder(),
    },
    { tutorial },
  );
  const strip = createBroughtStrip(ui, () => {
    strip.hide();
    run?.ui("dismiss", "brought strip");
    // Its button may have had focus, and nothing else redraws here.
    settleFocus();
  });
  const probe = createProbe(ui);
  const probed = new Set<number>();
  let planStart = run?.elapsed() ?? 0;
  interface TurnLog {
    turn: number;
    orders: readonly Order[];
    chargeOrder: ChargeOrder | null;
    planningMs: number;
    startedAt: number;
    doneAt: number | null;
    skipped: boolean;
    replays: number;
    speed: number;
    skippedAhead: boolean;
  }
  let turnLog: TurnLog | null = null;
  /** The turn on show, for the log: leaving the page logs a turn early, so `turnLog` may be gone. */
  const shownTurn = () => turnLog?.turn ?? active().state().turn - 1;
  const flushTurn = () => {
    if (!run || !turnLog) return;
    const t = turnLog;
    turnLog = null;
    run.turn({
      turn: t.turn,
      orders: t.orders,
      chargeOrder: t.chargeOrder,
      planningMs: t.planningMs,
      playbackMs: (t.doneAt ?? run.elapsed()) - t.startedAt,
      skipped: t.skipped || stages.reducedMotion(),
      replays: t.replays,
      speed: t.speed,
      ...(t.skippedAhead ? { skippedAhead: true } : {}),
    });
  };
  /** A probe is due on this turn and not yet asked. */
  const probeUnasked = (turn: number) =>
    !!run && probeDue(turn, settings.probe) && !probed.has(turn);
  /**
   * Plays the turn (Play Turn), or the waiting turns at once: Skip ahead (#101), or a
   * swallowed-germ wait played out without asking (#103). Skipped turns are logged with no
   * orders; the last one keeps the turn log for its playback.
   */
  const resolveTurn = (mode: PlayMode = "play") => {
    const controller = battle();
    if (!controller) return;
    const skipping = mode !== "play";
    const turn = controller.state().turn;
    const orders = skipping ? [] : controller.orders();
    const chargeOrder = skipping ? null : controller.chargeOrder();
    const now = run?.elapsed() ?? 0;
    flushTurn();
    const stop = (s: BattleState) => probeUnasked(s.turn);
    if (mode === "playOut") controller.playOut(stop);
    else if (mode === "skip") controller.skipAhead(stop);
    else controller.endTurn();
    const last = controller.state().turn - 1;
    if (run && last >= turn) {
      if (skipping)
        run.ui(
          mode === "skip" ? "skip ahead" : "play out",
          `turns ${turn} to ${last}`,
        );
      for (let t = turn; t < last; t++) {
        run.turn({
          turn: t,
          orders: [],
          chargeOrder: null,
          planningMs: t === turn ? now - planStart : 0,
          playbackMs: 0,
          skipped: false,
          replays: 0,
          speed: controller.speed(),
          skippedAhead: true,
        });
      }
      turnLog = {
        turn: last,
        orders,
        chargeOrder,
        planningMs: last === turn ? now - planStart : 0,
        startedAt: now,
        doneAt: null,
        skipped: false,
        replays: 0,
        speed: controller.speed(),
        skippedAhead: skipping,
      };
      strip.hide();
    }
  };
  /**
   * Start this fight over: the controller reloads the battle as the Campaign holds it (its start;
   * the Campaign only takes a fight's result when it ends, so the week and its score are
   * untouched). The turns already played stay in the session log. After a "reset" note the run
   * closes them with an abandoned outcome and opens the fight again, as a Continue does.
   */
  function restartFight() {
    if (battle()?.over() || (run && run.campaign().mode !== "battle")) return;
    flushTurn();
    run?.restartFight(active().state().turn);
    probed.clear();
    planStart = run?.elapsed() ?? 0;
    strip.hide();
    stages.reset();
  }
  /** Place: the swarms go on their vessels and turn 1 is planned next. */
  function place() {
    const swarms = stages.placement()?.placement() ?? [];
    const now = run?.elapsed() ?? 0;
    if (!stages.place()) return;
    run?.placement({
      swarms: swarms.flatMap((c) => (c ? [c] : [])),
      planningMs: now - planStart,
    });
    planStart = now;
    toSwarm("s1");
  }
  /** Asks this turn's probe first if one is due, then plays (resolveTurn). */
  function playTurns(mode: PlayMode) {
    flushTurn();
    const turn = active().state().turn;
    if (run && probeUnasked(turn)) {
      probe.ask(turn, (answer) => {
        probed.add(turn);
        run.probe(turn, answer ?? "(skipped)");
        resolveTurn(mode);
      });
      return;
    }
    resolveTurn(mode);
  }
  function endTurn() {
    if (probe.isOpen()) return;
    const placing = stages.placement();
    if (placing) {
      if (placing.canPlace()) place();
      return;
    }
    if (battle()?.canEndTurn()) playTurns("play");
  }
  function skipAhead() {
    if (!battle()?.canSkipAhead() || probe.isOpen()) return;
    playTurns("skip");
  }
  /**
   * A swallowed-germ wait plays out without asking (#103), once the turn that left it has played
   * back (at once with reduced motion). Called from refresh, so it waits a microtask rather than
   * resolving inside the controller's change callback.
   */
  let playOutQueued = false;
  function queuePlayOut() {
    if (playOutQueued || !battle()?.canPlayOut() || probe.isOpen()) return;
    playOutQueued = true;
    queueMicrotask(() => {
      playOutQueued = false;
      if (battle()?.canPlayOut() && !probe.isOpen()) playTurns("playOut");
    });
  }
  const outcomeOverlay = createOutcomeOverlay(
    ui,
    {
      onNext: () => {
        if (!run) {
          arcEnd?.onDone();
          return;
        }
        shell.nextWeek();
      },
      onPlayAgain: () => stages.reset(),
      onNewSeed: () => {
        validSeed = Math.floor(Math.random() * 1_000_000);
        const url = new URL(window.location.href);
        url.searchParams.set("seed", String(validSeed));
        window.history.replaceState(null, "", url);
        debug?.setSeed(validSeed);
        stages.reset();
      },
      onReplay: () => battle()?.replay(),
    },
    shell.signal,
  );
  // Part A's story card, over the final board; it takes the place of the outcome card.
  const storyMenu = arcEnd?.part === "a" ? createMenu(ui) : null;
  let outcomeShown = false;
  // Part B's table compares against part A's readings; part A's are read off its own fight.
  const readingsA = () => partAReadings(load(), active().state());
  const readout = document.createElement("div");
  readout.className = "zw-hud-readout";
  let hovered: Coord | null = null;
  let selected: Coord | null = null;
  const fmt = (c: Coord | null) => (c ? `${c.x},${c.y}` : "-");
  const updateReadout = () => {
    setItalicText(readout, `hover ${fmt(hovered)}  selected ${fmt(selected)}`);
  };
  updateReadout();
  // The playback the scene is animating, and the last one seen (to spot a new or finished one).
  let playing: Playback | null = null;
  let seen: Playback | null = null;
  let shown: typeof state | null = null;
  /** The cursor on the board and what it is over; hidden while a turn plays. */
  function syncCursor() {
    const at = cursor.shown && !playing ? cursor.at : null;
    view.setCursor(at);
    const over = active().hovered();
    if (at && !(over && sameCoord(over, at))) active().hover(at);
  }
  /** The keyboard takes the board: the cursor shows and the mouse's hover goes. */
  function showCursor(next: BoardCursor = cursor) {
    cursor = { ...next, shown: true };
    hovered = null;
    view.setHover(null);
    updateReadout();
    syncCursor();
  }
  /** The mouse or a finger takes the board. The cursor keeps its tile for the next arrow key. */
  function hideCursor() {
    if (!cursor.shown) return;
    cursor = { ...cursor, shown: false };
    view.setCursor(null);
  }
  /** Focus on the board, with the cursor on `at` if given. Only ever after a key. */
  function focusBoard(at: Coord | null = null) {
    if (at) cursor = { ...cursor, at };
    if (canvas.closest("[inert]")) return;
    stop.focus();
    showCursor();
  }
  /** A swarm was picked: a keyboard player goes on to the board, on that swarm if it is there. */
  function toSwarm(id: SwarmId) {
    const swarm = active()
      .displayState()
      .swarms.find((s) => s.id === id);
    if (lastInputWasKey()) focusBoard(swarm?.at);
  }
  /** A charge was picked (not put back): the same, on its first target. */
  function toChargeTarget() {
    const b = battle();
    if (!lastInputWasKey() || !b?.charges().some((c) => c.selected)) return;
    focusBoard(firstInReadingOrder(b.dose().targets));
  }
  /**
   * Where focus belongs once the screen has changed (#135): on the board as a fight opens and after
   * a turn has played, and whenever the focused control is gone. Waits while a card is open.
   */
  function settleFocus() {
    if (!mounted) return;
    if (canvas.closest("[inert]")) return;
    // A fight that is over has its card, or the tab that brings it back, to be on.
    const afterTurn = turnPlayed && !battle()?.over();
    turnPlayed = false;
    const byKey = lastInputWasKey();
    if (opening) {
      opening = false;
      const s = active().displayState();
      const at = openingTile(s.swarms, stages.view().vessels);
      if (byKey) focusBoard(at);
      else cursor = { at, shown: false };
    } else if (byKey && (afterTurn || focusLost())) focusBoard();
  }
  function refresh() {
    draw();
    settleFocus();
  }
  function draw() {
    // What to show, from whichever stage is on (placement or the fight).
    const v = stages.view();
    const a = active();
    const pb = v.playback;
    let snap = false;
    let began = false;
    if (playing && (playing.done || playing !== pb)) {
      snap = playing.skipped || playing !== pb;
      playing = null;
      if (run) {
        planStart = run.elapsed();
        if (turnLog) turnLog.doneAt = planStart;
      }
      playbackView.end();
      shown = null;
      turnPlayed = true;
    }
    if (pb !== seen) {
      seen = pb;
      if (pb && !pb.done) {
        began = true;
        playing = pb;
        playbackView.begin(pb);
        shown = pb.before;
      } else if (pb) {
        // Reduced motion: the turn was skipped at once.
        snap = true;
        turnPlayed = true;
        playbackView.summary(pb);
      }
    }
    const s = a.displayState();
    // During playback the playback view owns the board, tokens and swarms.
    if (!playing && s !== shown) {
      view.update(s);
      germView.update(s);
      granulomaView.update(s);
      // A swarm placed or picked up appears or goes at once; it never glides between vessels.
      swarmView.update(s, snap || v.placing);
      shown = s;
    }
    // The pre-turn telegraph stays up (dimmed) while the turn plays out over it.
    if (!playing || began) telegraphView.update(s, a.marks());
    telegraphView.setDim(playing !== null);
    germView.setGrowing(
      playing
        ? []
        : a
            .marks()
            .filter(
              (m) =>
                !m.cancelledBy &&
                !m.cancelledByCharge &&
                m.type !== "stall" &&
                (m.type === "grow" || !m.to),
            )
            .map((m) => m.germId),
    );
    const statuses = a.statuses();
    const { placing, orders } = v;
    const idle =
      playing || v.over
        ? []
        : statuses.filter((w) => w.status === "none").map((w) => w.swarmId);
    // The ring nudges until the first Play Turn, then stays steady: a swarm kept still on purpose
    // should not pulse for the rest of the fight.
    orderView.setSteady(s.turn > 1);
    orderView.update(s, orders, v.targets, idle, v.dose);
    glowView.setGlow(s.meds.glow);
    const sel = s.swarms.find((w) => w.id === a.selected());
    view.setSelected(sel?.at ?? null);
    view.setOptions(v.options);
    view.setVessels(v.vessels);
    const { forecast, wall, chargeOrderCard, outcome } = v;
    // A door a group lands on this turn carries the incoming ring: its flame goes over it.
    const landing = playing
      ? []
      : a
          .marks()
          .filter((m) => m.type === "arrive")
          .map((m) => m.from);
    view.setForecast(
      forecast?.rising ?? [],
      forecast?.maybeRising ?? [],
      landing,
    );
    const rising = risingCounts(forecast);
    const heat = heatKey(s, rising.sure, rising.maybe);
    selected = sel?.at ?? null;
    updateReadout();
    const chargeOrder = playing ? null : v.chargeOrder;
    if (outcome && !playing) {
      if (!outcomeShown) {
        outcomeShown = true;
        let extra;
        if (run) {
          flushTurn();
          if (run.campaign().mode === "battle") run.finishBattle(a.state());
          const c = run.campaign();
          extra = outcomeExtraFor(c);
        }
        if (storyMenu && arcEnd) {
          const readings = readingsA();
          arcEnd.onReadings?.(readings);
          const card = partAStoryCard(partAResult(load(), a.state()), {
            outcome: readingsBlock(readings),
          });
          storyMenu.show({
            title: card.title,
            paragraphs: card.paragraphs,
            overBoard: { look: OUTCOME_BUTTONS.peek, show: STORY_SHOW },
            buttons: [
              { label: card.button, primary: true, onClick: arcEnd.onDone },
            ],
          });
        } else {
          const final = a.state();
          const status = battleStatus(final);
          const rows = compareRows(arcEnd?.before, final, outcome.grade);
          if (final.kind === "skirmish") {
            const result = run?.campaign().result;
            outcomeOverlay.showSkirmish(
              result?.kind === "skirmish"
                ? result.outcome
                : skirmishFromBattle(outcome),
              extra,
            );
          } else
            outcomeOverlay.show(
              outcome,
              status,
              extra
                ? { kind: "week", extra }
                : arcEnd
                  ? {
                      kind: "arc",
                      label: arcEnd.label,
                      card: tutorial
                        ? {
                            summary: partBSummary(
                              arcById(arcEnd.arc),
                              outcome.grade,
                              status.reason === "backup",
                            ),
                            rows,
                            note: SKIPPED_LINE,
                          }
                        : undefined,
                    }
                  : { kind: "standalone" },
            );
        }
      }
    } else if (outcomeShown) {
      outcomeShown = false;
      outcomeOverlay.hide();
      storyMenu?.hide();
    }
    // Not mid-playback: the state is already the next turn's, and the bubble is empty anyway.
    let mark: CoachMark | null = null;
    let repeatable = false;
    if (!playing) {
      const input = coachInput(v);
      const coach = advanceCoach(env.coach.get(), input);
      env.coach.set(coach);
      mark = shownMark(coach, input);
      repeatable = canRepeat(coach, input);
    }
    coachBubble.update(mark);
    env.zoreo?.offerRepeat(repeatable ? repeatLast : null);
    showStatus({
      tissue: s.tissueHealth,
      damage: forecast?.tissueDamage ?? 0,
      leastDamage: forecast?.leastTissueDamage ?? 0,
      medLevel: s.meds.level,
      charges: s.meds.charges,
      choices: run ? weekChoices(run.campaign().life).total : null,
      noMedication: arcEnd?.part === "a",
    });
    hud.update({
      over: v.over,
      turn: s.turn,
      maxTurns: s.maxTurns,
      next: nextArrival(s),
      kind: s.kind,
      canEndTurn: v.canEndTurn,
      canSkipAhead: v.canSkipAhead,
      orders: statuses.map((w) => {
        const o = orders.find((q) => q.swarmId === w.swarmId);
        return {
          swarmId: w.swarmId,
          label: w.label,
          ready: o !== undefined || w.status === "placed",
          idle: w.status === "none",
          busy: w.status === "busy",
          selected: w.selected,
        };
      }),
      holding: orderCount(statuses).holding,
      hint: playing
        ? ""
        : placing
          ? placementHint(v.unplaced)
          : busyHint(s, a.selected()) ||
            waitingHint(s) ||
            endTurnHint(orderCount(statuses).holding),
      placing,
      announcement: stages.announcement(),
      info: a.info(),
      charges: playing ? [] : v.charges,
      noTargets: v.noTargets,
      chargeOrder: chargeOrder && {
        charge: chargeOrder.charge,
        detail: `-> ${chargeOrderTarget(s, chargeOrder)}`,
        problem: chargeOrderCard?.valid === false ? chargeOrderCard.text : null,
      },
      chargeOrderCard,
      key: {
        glow: s.meds.glow > 0,
        charges: v.charges.length > 0,
        kinds: GERM_ORDER.filter((k) =>
          s.germs.some((p) => !p.hidden && p.kind === k),
        ),
        heatLevels: heat.levels,
        forecast: heat.forecast,
        forecastMaybe: heat.forecastMaybe,
        incoming: incomingKey(s).incoming,
        incomingBlocked: incomingKey(s).blocked,
        vessels: placing,
        placementMoveRange: placementOn(s.settings)
          ? s.settings.moveRange
          : null,
        bigGermSize: s.settings.bigGermSize,
        fightHeat: s.settings.fightHeat,
        wallsOff: anyWallsOffNow(s),
      },
      odds: v.odds,
      problems: a.problems(),
      wall: tutorial
        ? null
        : wall && {
            swarmId: wall.swarmId,
            queued: wall.queued,
            reason: wall.reason,
            lines: wallOffLines(wall.swarmId, wall),
          },
      forecast: forecast && forecastLine(forecast),
      coachTarget: mark?.target ?? null,
      byKey: lastInputWasKey(),
      playback: {
        playing: playing !== null,
        speed: stages.speed(),
        canReplay: v.canReplay,
        turn: playing?.before.turn ?? s.turn,
      },
    });
    queuePlayOut();
    syncCursor();
  }
  const stop = createBoardStop(canvas, ui);
  shell.own(stop);
  let mounted = false;
  refresh();
  const debug = !facilitator.debugPanel
    ? null
    : createDebugPanel(panels.scroll, {
        scenario: state.scenario,
        seed: validSeed ?? defaultSeedFor(scenarioName),
        loadout: loadoutOptions,
        onRestart: (o) => {
          loadoutOptions = o;
          const url = new URL(window.location.href);
          writeLoadoutParams(url, o);
          window.history.replaceState(null, "", url);
          stages.reset();
        },
        skipPlayback: stages.reducedMotion(),
        onSkipPlayback: (on) => stages.setReducedMotion(on),
        mode: run ? "campaign" : "battle",
        onMode: (m) =>
          env.go(m === "campaign" ? { mode: "campaign" } : { mode: m }),
        session: run ? sessionOptions(run) : undefined,
      });
  if (debug) panels.scroll.append(readout);
  // Arc 1's coach teaches the battle, so the guide should not pop up again at the first Arc 2 fight.
  if (tutorial) help.markSeen();
  else help.showFirstTime();
  if (run && settings.brought) {
    const c = run.campaign();
    const skirmish = c.battleKind === "skirmish";
    const why = reasonText(c.result || skirmish ? [] : dueReasons(run));
    strip.show(
      skirmish
        ? SKIRMISH_HEADING.toLowerCase()
        : why
          ? why
          : "What you brought into this fight",
      broughtItems(c),
      skirmish,
    );
  }

  // Pointer events (not mouse) so touch works; the canvas must not pan or zoom on touch.
  canvas.style.touchAction = "none";
  const pickAt = (e: PointerEvent) => {
    const r = canvas.getBoundingClientRect();
    return view.pick(
      {
        x: ((e.clientX - r.left) / r.width) * 2 - 1,
        y: -(((e.clientY - r.top) / r.height) * 2 - 1),
      },
      camera,
    );
  };
  canvas.addEventListener(
    "pointermove",
    (e) => {
      // The browser reports a mouse at rest again when the page changes under it.
      if (cursor.shown && e.isTrusted && !e.movementX && !e.movementY) return;
      hideCursor();
      hovered = pickAt(e);
      view.setHover(hovered);
      updateReadout();
      active().hover(hovered);
    },
    { signal: shell.signal },
  );
  canvas.addEventListener(
    "pointerdown",
    (e) => {
      hideCursor();
      hovered = pickAt(e);
      view.setHover(hovered);
      active().hover(hovered);
      active().tap(hovered);
    },
    { signal: shell.signal },
  );
  // A press does not focus the board, and takes focus off whatever has it: Enter then plays the turn.
  canvas.addEventListener(
    "mousedown",
    (e) => {
      e.preventDefault();
      (document.activeElement as HTMLElement | null)?.blur();
    },
    { signal: shell.signal },
  );
  canvas.addEventListener(
    "focus",
    () => {
      if (lastInputWasKey()) showCursor();
    },
    { signal: shell.signal },
  );
  // The number keys, T, P and S work wherever focus is on the battle screen. Not in a dialog such as
  // the menu, and not with Ctrl, Meta or Alt, so Cmd+1 still switches browser tabs.
  const boardKeys = (e: KeyboardEvent) =>
    !document.activeElement?.closest('[role="dialog"]') &&
    !e.ctrlKey &&
    !e.metaKey &&
    !e.altKey;
  window.addEventListener(
    "keydown",
    (e) => {
      if (help.isOpen() || probe.isOpen()) return;
      const t = e.target as HTMLElement | null;
      if (t && ["INPUT", "SELECT", "TEXTAREA"].includes(t.tagName)) return;
      const b = battle();
      const playback = b?.mode() === "playback";
      const onBoard = t === canvas;
      const key = e.key.toLowerCase();
      if (isArrow(e.key)) {
        if (!onBoard || !boardKeys(e)) return;
        e.preventDefault();
        if (!playback)
          showCursor(arrowCursor(cursor, e.key, active().state().board));
      } else if (e.key === "Enter" || e.key === " ") {
        // A focused control turns Enter and Space into its own click.
        if (t?.closest("button:not(:disabled), summary")) return;
        const onNothing = !t || t === document.body;
        if (!playback && !onBoard && !onNothing) return;
        e.preventDefault();
        if (e.repeat) return;
        if (playback) b?.skip();
        else if (onBoard) actOnCursor(e);
        else if (e.key === "Enter") endTurn();
      } else if (!boardKeys(e) || e.repeat) {
        return;
      } else if (/^[1-9]$/.test(e.key)) {
        if (playback) return;
        active().pickNumber(Number(e.key));
        const id = active().selected();
        if (id === `s${e.key}`) toSwarm(id);
      } else if (key === "t") {
        const to = jumpTile(
          cursor.at,
          active().usefulTiles(),
          e.shiftKey ? "previous" : "next",
        );
        if (!to) return;
        focusBoard(to);
      } else if (key === "p") {
        endTurn();
      } else if (key === "s" && !tutorial) {
        skipAhead();
      } else {
        return;
      }
      settleFocus();
    },
    { signal: shell.signal },
  );
  /** Enter or Space on the board: a tap on the cursor's tile. A cursor the mouse hid comes back first. */
  function actOnCursor(e: KeyboardEvent) {
    if (!boardKeys(e)) return;
    if (cursor.shown) active().tap(cursor.at);
    else showCursor();
  }
  shell.listen();
  canvas.addEventListener(
    "pointerleave",
    () => {
      if (cursor.shown) return;
      hovered = null;
      view.setHover(null);
      updateReadout();
      active().hover(null);
    },
    { signal: shell.signal },
  );

  // "Choose" or "Tap": the words follow the player. Only the words, as the input is still on its way.
  shell.own(onInputChange(draw));
  shell.own(onBoardFreed(settleFocus));
  mounted = true;
  settleFocus();

  shell.own(strip);
  shell.own(probe);
  if (storyMenu) shell.own(storyMenu);
  shell.own(() => status.clear());
  shell.own(() => coachBubble.clear());
  shell.own(() => env.zoreo?.offerRepeat(null));
  // Last in, first out: the turn in progress is logged before anything is torn down.
  shell.own(flushTurn);

  return {
    leave: flushTurn,
    setStats: (text) => debug?.setStats(text),
    tick(dt) {
      battle()?.tick(dt);
      if (playing) {
        playbackView.frame(playing.time);
        const tissue = playbackView.tissue();
        const live = tissue ?? playing.before.tissueHealth;
        if (statusIn && live !== shownTissue) {
          showStatus({ ...statusIn, tissue: live, damage: 0 });
        }
        hud.setLive(
          playing.timeline.duration > 0
            ? playing.time / playing.timeline.duration
            : 1,
        );
      }
      playbackView.tick(dt);
      germView.tick(dt);
      swarmView.tick(dt);
      orderView.tick(dt);
      glowView.tick(dt);
      view.tick(dt);
    },
    back: shell.menu ? () => shell.handleBack() : undefined,
    dispose: () => shell.dispose(),
  };
}

function dueReasons(run: Run) {
  const life = run.campaign().life;
  return battleDueReasons(life);
}
