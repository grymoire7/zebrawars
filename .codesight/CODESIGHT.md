# zebrawars — AI Context Map

> **Stack:** raw-http | none | unknown | typescript

> 0 routes | 0 models | 0 components | 93 lib files | 1 env vars | 3 middleware | 0% test coverage
> **Token savings:** this file is ~7,100 tokens. Without it, AI exploration would cost ~34,200 tokens. **Saves ~27,100 tokens per conversation.**
> **Last scanned:** 2026-12-27 18:14 — re-run after significant changes

---

# Libraries

- `docs/specs/build-clinician-form.py`
  - function underscore_field: (match) -> str
  - function convert: (text) -> str
  - function main: () -> int
- `e2e/support.ts`
  - function watchErrors: (page) => () => string[]
  - function changedPixels: (a, b, tolerance) => number
  - function colouredShare: (rgba, tolerance) => number
  - function expectColourfulBackdrop: (page) => Promise<void>
  - function screenPixels: (page, locator?, style?) => Promise<Uint8Array>
  - function canvasPixels: (page) => Promise<number>
  - _...16 more_
- `src/render/boardView.ts`
  - function createBoardView: (scene, state) => BoardView
  - interface BoardView
  - type BoardSource
  - const ORDER_COLOR
- `src/render/cellShape.ts`
  - function cellHash: (x, y, salt) => number
  - function cellOutline: (x, y) => Point2[]
  - function outlineArea: (pts) => number
  - interface Point2
  - const CELL_POINTS
- `src/render/fxView.ts` — function createFxView: (scene) => FxView, interface FxView
- `src/render/germView.ts`
  - function createGermView: (scene, tilePosition) => void
  - interface GermView
  - const KIND_COLOR: Record<GermKindId, number>
- `src/render/glowView.ts` — function createGlowView: (scene, extent) => GlowView, interface GlowView
- `src/render/granulomaView.ts` — function createGranulomaView: (scene, tilePosition) => void, interface GranulomaView
- `src/render/insetView.ts` — function createInsetView: (root, state) => InsetView, interface InsetView
- `src/render/labelText.ts`
  - function labelTextWidth: (g, text) => number
  - function drawLabelText: (g, text, x, y) => void
  - type TextPen
- `src/render/labels.ts`
  - function setLabelBoost: (width, height) => void
  - function labelMaterial: (text, {...}, background, 28, 34, 0.9) => void
  - function sizeLabel: (sprite, height, maxWidth) => void
  - function labelSprite: (text, height, opts?) => THREE.Sprite
  - function labelWidth
  - interface LabelOptions
  - _...1 more_
- `src/render/launch.ts`
  - function clientToNdc: (x, y, rect) => void
  - function hitPlane: (origin, dir, y) => Vec3 | null
  - interface Vec3
- `src/render/motion.ts` — function calm
- `src/render/orderView.ts`
  - function createOrderView: (scene, tilePosition) => void
  - interface DoseMarks
  - interface OrderView
- `src/render/pieceIcons.ts` — function takePieceIcons: (renderer) => void, function paintedSquare: (image, "data" | "width" | "height">) => void
- `src/render/pieces.ts`
  - function addBead: (body, fill, outline, sphere, x, y, z, r) => void
  - function dotRadius: (n) => number
  - function dotHalfExtent: (n) => number
  - function dotSlots: (n) => readonly
  - const NEUTROPHIL_COLOR
  - const NEUTROPHIL_FLATTEN: readonly [number, number, number]
  - _...2 more_
- `src/render/playback.ts`
  - function buildTimeline: (before, events) => Timeline
  - function beatProgress: (beat, t) => number
  - function createPlayback: (before, events, after, speed) => Playback
  - interface ResolveStepSpan
  - interface Timeline
  - interface Playback
  - _...6 more_
- `src/render/playbackView.ts`
  - function createPlaybackView: (v) => PlaybackView
  - interface PlaybackView
  - const BITE_LABEL
  - const PAIR_LABEL
- `src/render/scene.ts`
  - function boardCorners: (extent) => THREE.Vector3[]
  - function frameBoard: (camera, extent, w, h, reservedTop) => void
  - function framedBoardBox: (extent, w, h, reservedTop) => void
  - function addBoardLights: (scene) => void
  - function createScene: (canvas, extent, reserve?) => SceneContext
  - interface SceneContext
  - _...2 more_
- `src/render/skinPieceView.ts` — function createSkinPieceView: (scene, tilePosition) => void, interface SkinPieceView
- `src/render/swarmView.ts`
  - function createSwarmView: (scene, tilePosition) => void
  - interface SwarmPose
  - interface SwarmView
- `src/render/telegraphView.ts`
  - function createTelegraphView: (scene, tilePosition) => void
  - interface TelegraphView
  - const ARRIVE_LABEL_HEIGHT
- `src/render/tissueTexture.ts`
  - function basePlaneUnits: (board) => void
  - function createGlowTexture: (planeUnits) => THREE.CanvasTexture
  - function createTissueTexture: (planeUnits) => THREE.CanvasTexture
- `src/render/viewTestKit.ts`
  - function fakeScene: () => void
  - function ownedBy: (group) => Set<Disposable>
  - function spriteMaterials: (group) => Set<Disposable>
  - function watchFreed: (things) => Set<Disposable>
  - function vec3
  - interface Disposable
  - _...2 more_
- `src/sim/battle/bots.ts`
  - function planFromBots: (bot, chargeBot) => TurnPlanner
  - function nearestPlacement: (battle) => Placement
  - function playBattle: (planner, start, seed) => void
  - function playBattle: (bot, start, seed, chargeBot?) => void
  - function playBattle: (player, start, seed, chargeBot) => void
  - interface BotTurn
  - _...6 more_
- `src/sim/battle/carried.ts`
  - function ageLoads: (before, after) => BattleState
  - function spendBreakoutMarks: (battle) => BattleState
  - function withoutMark: (g) => LoadedGerm
  - function bodyWallsOffNow: (battle, swarm) => boolean
  - function anyWallsOffNow: (battle) => boolean
  - function bodyWallsOff: (battle) => void
  - _...4 more_
- `src/sim/battle/chargeOrder.ts`
  - function chargeCovers: (charge, kind) => boolean
  - function chargeMaxSize: (charge) => number
  - function availableCharges: (battle) => ChargeKind[]
  - function chargeOrderProblem: (battle, orders, chargeOrder) => string | null
  - function withoutClearedLoad: (battle, chargeOrder) => BattleState
  - function applyChargeOrder: (before, after, orders, chargeOrder) => void
  - _...4 more_
- `src/sim/battle/germStarts.ts`
  - function doorTiles: (settings) => readonly Coord[]
  - function variedDraws: (seed) => (candidates: readonly Coord[]) => Coord | null
  - function variedStartTiles: (settings, min, taken) => Coord[]
  - function swarmEntries
- `src/sim/battle/inflammation.ts`
  - function inflammationAt: (battle, at) => number
  - function fightsIn: (events) => FightHeat[]
  - function inflammationChanges: (battle, start, fights, {...}) => TileHeat[]
  - function tissueDamageFor: (tiles) => number
  - function applyInflammation: (battle, start, fights, options) => void
  - function fightHeatFor
  - _...4 more_
- `src/sim/battle/intents.ts`
  - function landingBlockers: (battle) => Set<TileId>
  - function stallChance: (glow) => number
  - function generateIntents: (battle) => BattleState
  - function initBattle: (battle) => BattleState
  - function telegraph: (current, orders, chargeOrder) => TelegraphMark[]
  - interface TelegraphMark
- `src/sim/battle/orders.ts`
  - function moveRange: (battle, "settings">, swarm, "busyTurns" | "load">, inflammation) => number
  - function swarmMoveRange: (battle, swarm) => number
  - function needsLoadSlot: (battle, "settings">, p) => boolean
  - function validateOrders: (battle, orders) => OrderCheck[]
  - function orderProblems: (battle, orders) => string[]
  - function withOrder: (orders, order) => Order[]
  - _...25 more_
- `src/sim/battle/outcome.ts`
  - function freeGerms: (battle) => number
  - function aliveInside: (battle) => number
  - function battleStatus: (battle) => BattleStatus
  - function reservoirs: (battle) => Reservoir[]
  - function gradeOutcome: (battle) => BattleOutcome
- `src/sim/battle/placement.ts`
  - function vesselTaken: (battle, at) => boolean
  - function openVessels: (battle) => Coord[]
  - function placementProblems: (battle, placement) => string[]
  - function placedSwarms: (placement) => Swarm[]
  - function placeSwarms: (battle, placement) => void
  - const PLACEMENT_PROBLEM
- `src/sim/battle/resolve.ts`
  - function applyOrders: (battle, orders, chargeOrder, {...}, killRolls) => void
  - function turnProblems: (battle, orders, chargeOrder) => string[]
  - function resolveTurn: (battle, orders, chargeOrder) => TurnResult
  - function foreseeTurn: (battle, orders, chargeOrder) => BattleState
  - function inflammationPreview: (battle, orders, chargeOrder) => InflammationPreview
  - function canSkipAhead: (battle) => boolean
  - _...7 more_
- `src/sim/battle/setup.ts`
  - function chargesFor: (medLevel, doctorVisit) => MedCharges
  - function medStateFor: (medLevel, doctorVisit) => MedState
  - function battleFromLoadout: (loadout, settings) => void
  - function swarmIdAt
  - function freshSwarm
- `src/sim/battle/testSupport.ts`
  - function rules87Off
  - function duelBoard
  - function firstBoardFixed
  - function placed
  - const RULES_87_OFF
  - const RULES_112_OFF
  - _...1 more_
- `src/sim/battleDepthSurvey.ts`
  - function survey: (name) => Record<BattleKind, Acc>
  - function printTable: (lines) => void
  - function per
  - function pct
  - function num
  - interface Acc
- `src/sim/board.ts`
  - function createBoard: (width, height) => Board
  - function inBounds: (board, "width" | "height">, c) => boolean
  - function tileId: (board, c) => TileId
  - function coordOf: (board, id) => Coord
  - function sameCoord: (a, b) => boolean
  - function compareCoords: (a, b) => number
  - _...10 more_
- `src/sim/campaign.ts`
  - function createCampaign: (opts) => CampaignStep
  - function lifeAction: (c, step) => void
  - function endWeek: (c) => CampaignStep
  - function startSkin: (c) => CampaignStep
  - function restartBattle: (c) => CampaignStep
  - function resolveSkin: (c, grade, moves) => CampaignStep
  - _...15 more_
- `src/sim/campaignBots.ts`
  - function thoughtfulPlay: (start, seed) => void
  - function playLifeWeek: (c, plan) => Campaign
  - function playSkinWeek: (c, player) => Campaign
  - function playCampaign: (bot, seed, {...}, skinPlayer, ...opts }, /** Called with each battle's opening state before it is played (for surveys) => void
  - interface CampaignPlan
  - interface PlayCampaignOptions
  - _...4 more_
- `src/sim/difficulty.ts`
  - function difficultyOf
  - function startEnergyOf
  - type DifficultyId
  - const DIFFICULTIES: readonly DifficultyId[]
- `src/sim/enumerate.ts` — function enumeratePlans: (base, offered) => Plan[], interface Plan
- `src/sim/germNames.ts`
  - function germList: (kinds) => string
  - function shapeNoun: (shape, plural) => string
  - function germName
  - function germScientific
  - function germShort
  - function germDescription
  - _...11 more_
- `src/sim/germs.ts`
  - function isGermKindId: (kind) => kind is GermKindId
  - function germKind: (kind) => GermKindDef
  - function wallOf: (p) => Wall
  - interface GermKindDef
  - type Wall
  - type GermShape
  - _...3 more_
- `src/sim/life/activities.ts`
  - function exposureKind: (activity, i) => GermKindId
  - function offeredFor: (week) => readonly OfferedActivityId[]
  - function isActivityId: (id) => id is ActivityId
  - function activityDef: (id) => ActivityDef
  - function versionsOf: (base) => ActivityId[]
  - function placementCost: (activity) => number
  - _...5 more_
- `src/sim/life/body.ts`
  - function bodyRoll: (seed, week, day, i) => number
  - function symptomDayFor: (size) => number
  - function growthDayOf: (r) => number
  - function toLifeReservoirs: (carried) => LifeReservoir[]
  - function viralFeverDay: (seed, week) => number | null
  - function scheduledSymptoms: (seed, week, reservoirs) => Symptom[]
  - _...5 more_
- `src/sim/life/bots.ts`
  - function planPlacements: (plan) => readonly Placement[]
  - function placeFitting: (life, placements) => LifeState
  - function bestPlacements: (life, versions, "risky" | "smarter">>) => readonly Placement[]
  - function playWeek: (bot, seed, week, event?) => LifeState
  - interface Placement
  - interface WeekPlan
  - _...2 more_
- `src/sim/life/calendar.ts`
  - function lifeRngSeed: (seed, week) => number
  - function activityRoll: (seed, week, activity) => number
  - function createLife: (opts) => LifeState
  - function weekStartEvents: (life) => LifeEvent[]
  - function findPlaced: (life, activity) => void
  - function blockedBy: (life, day, slot) => EventId | null
  - _...24 more_
- `src/sim/life/events.ts`
  - function eventDef: (id) => EventDef
  - function eventFor: (seed, week) => EventId
  - interface EventDef
  - const EVENT_IDS: readonly EventId[]
- `src/sim/life/loadout.ts`
  - function battleSeed: (life) => number
  - function patrolThreats: (rng, t) => Exposure[]
  - function battleWaves: (threats, w) => Pick<Loadout, "exposures" | "arrivals">
  - function loadoutFromLife: (life) => Loadout
  - function battleDue: (life) => BattleDue
  - interface Exposure
  - _...3 more_
- `src/sim/life/meds.ts`
  - function medLevelOf: (doses) => number
  - function missedDosesOf: (doses) => number
  - function streakOf: (doses) => number
  - function preWeekDoses: (week) => Dose[]
- `src/sim/life/preview.ts`
  - function activityPreview: (_life, activity) => ActivityPreview
  - function exposurePreview: (life) => WeekPreview
  - interface ActivityPreview
  - interface WeekPreview
- `src/sim/names.ts` — function joinNames, function swarmName
- `src/sim/params.ts`
  - function placementOn
  - function turnLimit
  - function battleSettings
  - const CARRIED_OFF
  - const CARRIED_ON
  - const PARAMS
- `src/sim/rng.ts`
  - function rngFromSeed: (seed) => RngState
  - function rngNext: (rng) => void
  - function rngInt: (rng, n) => void
  - function mulberry32: (seed) => () => number
  - interface RngState
- `src/sim/scenarios.ts`
  - function firstBoardLoadout: (seed, medLevel) => Loadout
  - function duelLoadout: (seed, medLevel) => Loadout
  - function lakeWeekLoadout: (seed, medLevel) => Loadout
  - function skirmishLoadout: (seed, medLevel) => Loadout
  - function tripWeekLoadout: (seed, medLevel) => Loadout
  - function tutorialALoadout: (seed) => Loadout
  - _...10 more_
- `src/sim/score.ts`
  - function activityChoices: (activity) => void
  - function weekChoices: (life) => ChoicesParts
  - function plannedChoices: (life) => ChoicesParts
  - function weekOutcomeScore: (result, carriedCount) => OutcomeScoreParts
  - function weekScore: (life, result, carriedCount) => WeekScore
  - function campaignScore: (weeks) => CampaignScore
  - _...4 more_
- `src/sim/sessionLog.ts`
  - function createSessionLog: (seed, cycles, t, difficulty) => SessionLog
  - function appendEntry: (log, entry) => SessionLog
  - function entriesFor: (step, t) => SessionEntry[]
  - function logStep: (log, step, t) => SessionLog
  - function exportSessionLog: (log) => string
  - function readSessionLog: (data) => SessionLog
  - _...5 more_
- `src/sim/skin/boards.ts`
  - function blockedOf: (board) => number[]
  - function isConnected: (board) => boolean
  - function boardById: (id) => SkinBoard
  - function pickBoard: (seed, avoid) => SkinBoard
  - interface SkinBoard
  - const SKIN_SIZE
  - _...1 more_
- `src/sim/skin/bots.ts`
  - function chooseMove: (state, tier, rng) => BotPick
  - function playGame: (board, player, germ, seed) => void
  - function playWeekGame: (board, player, germ, seed) => void
  - type SkinTier
  - type SkinPlayer
  - const SKIN_TIERS
- `src/sim/skin/lookahead.ts` — function lookaheadMove: (state) => number
- `src/sim/skin/rules.ts`
  - function newGame: (board) => SkinState
  - function neighborsOf: (state, tile) => number[]
  - function capacityOf: (state, tile) => number
  - function legalMoves: (state, side) => number[]
  - function playMove: (state, tile) => SkinStep
  - interface SkinTile
  - _...5 more_
- `src/sim/skin/testSupport.ts` — function stateFrom: (rows, toMove) => SkinState
- `src/sim/skin/week.ts`
  - function skinTierFor: (goal) => SkinTier
  - function skinWeekFor: (input) => WeekSkin
  - interface WeekSkin
  - interface SkinWeekInput
- `src/sim/skirmish.ts`
  - function skirmishFromBattle: (outcome) => SkirmishOutcome
  - function skinSkirmish: (grade, moves) => SkirmishOutcome
  - function canReplay
  - function hasBattleToShow
  - function showsTissue
  - interface SkirmishOutcome
  - _...1 more_
- `src/sim/validate.ts`
  - function validateBattle: (battle) => string[]
  - function validateLife: (life) => string[]
  - function validateCampaign: (c) => string[]
- `src/theme/palette.ts`
  - function hex: (name) => number
  - function applyCssTokens: (root) => void
  - type PaletteName
  - const PALETTE
- `src/ui/activityStyle.ts`
  - function activityAccent: (id) => PaletteName
  - function activityTint: (id) => PaletteName
  - function activityBadge: (id, size) => HTMLElement
  - type ActivityFamily
  - const ACTIVITY_FAMILY: Readonly<Record<string, ActivityFamily>>
  - const ACTIVITY_ICON: Readonly<Record<string, string>>
- `src/ui/boardStop.ts`
  - function createBoardStop: (canvas, root, words) => BoardStop
  - function focusLost: () => boolean
  - function boardKeysOn
  - function pointerAtRest
  - interface BoardStopWords
  - interface BoardStop
  - _...2 more_
- `src/ui/broughtStrip.ts`
  - function createBroughtStrip: (root, onDismiss) => void
  - interface BroughtView
  - interface BroughtStrip
- `src/ui/cardTab.ts` — function createCardTab: (label, onClick) => void
- `src/ui/coachBubble.ts` — function createCoachBubble: (root, onClose) => void, interface CoachBubble
- `src/ui/debugPanel.ts`
  - function createDebugPanel: (root, opts) => DebugPanel
  - interface DebugLoadout
  - interface SessionDebug
  - interface DebugPanelOptions
  - interface DebugPanel
  - type DebugMode
- `src/ui/download.ts` — function downloadText: (name, text) => void, function copyText: (text) => Promise<boolean>
- `src/ui/gameMenu.ts`
  - function createGameMenu: (root, opts) => GameMenu
  - interface GameMenuOptions
  - interface FacilitatorMenu
  - interface GameMenu
- `src/ui/help.ts`
  - function battleHelpLines: (settings) => HelpLines
  - function createHelp: (root, opts) => Help
  - function placementHelp
  - function bigGermHelp
  - function granulomaHelp
  - interface Help
  - _...14 more_
- `src/ui/hud.ts`
  - function swarmKeyRows: (k, "vessels" | "placementMoveRange" | "wallsOff">) => SwarmKeyRow[]
  - function offeredCharges: (before, string>, charges, turn) => Map<string, string>
  - function dockPrompt: (m, "playback" | "charges" | "noTargets" | "wall" | "over" | "orders"
  > &
    Pick<HudModel, "placing" | "byKey">) => string
  - function createHud: (mounts, handlers, options) => Hud
  - function chargeSetText
  - function endTurnLabel
  - _...33 more_
- `src/ui/icons.ts`
  - function setIconPicture: (name, url) => void
  - function icon: (name) => HTMLImageElement | SVGSVGElement
  - type IconName
  - const ICON_NAMES
- `src/ui/index.ts` — function getUiRoot: () => HTMLElement, function getPanels: () => void
- `src/ui/infoTip.ts`
  - function createInfoTips: () => InfoTipFactory
  - interface InfoTip
  - type InfoTipFactory
- `src/ui/interlude.ts`
  - function createInterlude: (root) => Interlude
  - interface WeekTileLine
  - interface WeekTile
  - interface ScoreBadge
  - interface ScoreSide
  - interface ScoreRow
  - _...5 more_
- `src/ui/italics.ts`
  - function italicRuns: (text) => TextRun[]
  - function italicNodes: (text) => Node[]
  - function setItalicText: (el, text) => void
  - function plainText
  - interface TextRun
- `src/ui/keyboardClick.ts` — function byKeyboard
- `src/ui/lastInput.ts`
  - function onInputChange: (fn) => void
  - function trackInput: (target) => void
  - function lastInputWasKey
- `src/ui/lifePanel.ts`
  - function slotAriaLabel: (s, name) => string
  - function createLifePanel: (mounts, h) => LifePanel
  - interface LifeActivityModel
  - interface LifeSlotModel
  - interface LifeSummaryModel
  - interface LifePanelModel
  - _...2 more_
- `src/ui/menu.ts` — function createMenu: (root) => Menu, interface Menu
- `src/ui/modal.ts`
  - function onBoardFreed: (fn) => void
  - function holdModal: (owner) => void
  - function releaseModal: (owner) => void
  - function returnFocus: (to) => void
- `src/ui/outcome.ts`
  - function skirmishCard: (outcome, extra?) => void
  - function outcomeHeading: (grade, reason) => void
  - function outcomeCardView: (outcome, status, card) => OutcomeCardView
  - function onEscape: (target, fn) => void
  - function createOutcomeOverlay: (root, handlers, signal?) => OutcomeOverlay
  - function TISSUE_LEFT
  - _...21 more_
- `src/ui/probe.ts`
  - function createProbe: (root) => Probe
  - interface Probe
  - const SKIP_LABEL
- `src/ui/spoken.ts` — function spokenOnly: (text) => HTMLElement, function setSpokenText: (el, text, spoken) => void
- `src/ui/statusStrip.ts`
  - function createStatusStrip: (mount) => StatusStrip
  - interface StatusCell
  - interface StatusModel
  - interface StatusStrip
  - type StatusBar
- `src/ui/titleScene.ts`
  - function createBoardBackdrop: (board) => void
  - function wordmarkMarkup: () => string
  - function betaBadgeMarkup: () => string
  - function createTitleScene: (root, before) => TitleScene
  - interface TitleScene
- `src/ui/zoreoCorner.ts` — function createZoreoCorner: (board) => ZoreoCorner, interface ZoreoCorner

---

# Config

## Environment Variables

- `CI` **required** — playwright.config.ts

## Config Files

- `tsconfig.json`
- `vite.config.ts`

---

# Middleware

## custom
- full-battle-strategy-design — `docs/specs/full-battle-strategy-design.md`
- enumerate — `src/sim/enumerate.ts`
- strategy — `tmp/strategy.md`

---

# Dependency Graph

## Most Imported Files (change these carefully)

- `src/sim/params.ts` — imported by **101** files
- `src/sim/types.ts` — imported by **84** files
- `src/sim/germs.ts` — imported by **40** files
- `src/sim/battle/setup.ts` — imported by **37** files
- `src/sim/battle/testSupport.ts` — imported by **34** files
- `src/sim/battle/resolve.ts` — imported by **32** files
- `src/sim/rng.ts` — imported by **32** files
- `src/sim/board.ts` — imported by **30** files
- `src/sim/life/types.ts` — imported by **29** files
- `src/sim/scenarios.ts` — imported by **28** files
- `src/app/arcs.ts` — imported by **27** files
- `src/sim/life/loadout.ts` — imported by **27** files
- `src/sim/germNames.ts` — imported by **27** files
- `src/sim/campaign.ts` — imported by **26** files
- `src/ui/italics.ts` — imported by **25** files
- `src/sim/battle/intents.ts` — imported by **25** files
- `src/sim/life/calendar.ts` — imported by **25** files
- `src/sim/life/activities.ts` — imported by **24** files
- `src/app/run.ts` — imported by **22** files
- `src/sim/validate.ts` — imported by **22** files

## Import Map (who imports what)

- `src/sim/params.ts` ← `e2e/coach.spec.ts`, `e2e/keyboard.spec.ts`, `e2e/placement.spec.ts`, `e2e/reload.spec.ts`, `e2e/summary.spec.ts` +96 more
- `src/sim/types.ts` ← `e2e/keyboard.spec.ts`, `e2e/support.ts`, `src/app/arrivalModel.test.ts`, `src/app/arrivalModel.ts`, `src/app/battleModel.ts` +79 more
- `src/sim/germs.ts` ← `src/app/arrivalModel.ts`, `src/app/battleScreen.ts`, `src/app/campaignModel.ts`, `src/app/coachCoverage.test.ts`, `src/app/coachModel.test.ts` +35 more
- `src/sim/battle/setup.ts` ← `e2e/keyboard.spec.ts`, `src/app/arrivalModel.test.ts`, `src/app/battleScreen.ts`, `src/app/battleStages.test.ts`, `src/app/coachCoverage.test.ts` +32 more
- `src/sim/battle/testSupport.ts` ← `src/app/battleStages.test.ts`, `src/app/coachCoverage.test.ts`, `src/app/coachModel.test.ts`, `src/app/outcomeExtra.test.ts`, `src/app/playerIds.test.ts` +29 more
- `src/sim/battle/resolve.ts` ← `src/app/battleStages.ts`, `src/app/coachCoverage.test.ts`, `src/app/coachModel.test.ts`, `src/app/coachModel.ts`, `src/app/controller.test.ts` +27 more
- `src/sim/rng.ts` ← `src/app/coachCoverage.test.ts`, `src/app/coachModel.test.ts`, `src/app/skinModel.test.ts`, `src/app/skinScreen.ts`, `src/sim/battle/bots.test.ts` +27 more
- `src/sim/board.ts` ← `e2e/keyboard.spec.ts`, `src/app/battleScreen.ts`, `src/app/boardCursor.ts`, `src/app/controller.ts`, `src/app/info.ts` +25 more
- `src/sim/life/types.ts` ← `src/app/arcModel.ts`, `src/app/lifeOdds.test.ts`, `src/app/lifeOdds.ts`, `src/app/lifePanelModel.test.ts`, `src/app/lifePlan.test.ts` +24 more
- `src/sim/scenarios.ts` ← `e2e/keyboard.spec.ts`, `src/app/arcs.ts`, `src/app/arrivalModel.test.ts`, `src/app/battleStages.test.ts`, `src/app/coachModel.test.ts` +23 more

---

# Test Coverage

> **0%** of routes and models are covered by tests
> 148 test files found

---

# CI/CD Pipelines

## GitHub Actions (1 workflow)

| Workflow | Triggers | Jobs | Deploy | Environments |
|---|---|---|---|---|
| Deploy to DreamHost | push, workflow_dispatch | 3 | — | — |

### Deploy to DreamHost

> `.github/workflows/deploy.yml`

- **check** on `ubuntu-latest` — 6 steps
  - `actions/checkout@v5`
  - `jdx/mise-action@v2`
  - `actions/upload-artifact@v4`
- **browser** on `ubuntu-latest` — 7 steps
  - `actions/checkout@v5`
  - `jdx/mise-action@v2`
  - `actions/upload-artifact@v4`
- **deploy** on `ubuntu-latest` — 2 steps (needs: check, browser)
  - `actions/download-artifact@v4`
  - `wlixcc/SFTP-Deploy-Action@v1.2.6`

### Secrets

- `DREAMHOST_HOST`
- `DREAMHOST_PASSWORD`
- `DREAMHOST_REMOTE_PATH`
- `DREAMHOST_USERNAME`

---
_Source: .github/workflows/deploy.yml_
_Generated by codesight-cicd-plugin_

---

_Generated by [codesight](https://github.com/Houseofmvps/codesight) — see your codebase clearly_