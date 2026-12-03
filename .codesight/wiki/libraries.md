# Libraries

> **Navigation aid.** Library inventory extracted via AST. Read the source files listed here before modifying exported functions.

**74 library files** across 5 modules

## Sim (34 files)

- `src/sim/life/calendar.ts` — lifeRngSeed, cardRoll, createLife, weekStartEvents, findPlaced, blockedBy, …
- `src/sim/battle/orders.ts` — moveRange, swarmMoveRange, validateOrders, orderProblems, withOrder, moveOptions, …
- `src/sim/campaign.ts` — createCampaign, lifeAction, endWeek, startSkin, resolveSkin, battleTurn, …
- `src/sim/board.ts` — createBoard, inBounds, tileId, coordOf, sameCoord, compareCoords, …
- `src/sim/scenarios.ts` — firstBoardLoadout, duelLoadout, lakeWeekLoadout, skirmishLoadout, tripWeekLoadout, tutorialALoadout, …
- `src/sim/organisms.ts` — organismList, formNoun, organismName, organismScientific, organismShort, organismDescription, …
- `src/sim/life/body.ts` — bodyRoll, symptomDayFor, growthDayOf, toLifeReservoirs, viralFeverDay, scheduledSymptoms, …
- `src/sim/battle/chargeOrder.ts` — chargeCovers, chargeMaxSize, availableCharges, chargeOrderProblem, withoutClearedLoad, applyChargeOrder, …
- `src/sim/life/cards.ts` — exposureKind, handFor, isCardId, cardDef, versionsOf, placementCost, …
- `src/sim/life/loadout.ts` — battleSeed, skirmishExposures, skirmishWaves, fullWaves, loadoutFromLife, battleDue, …
- `src/sim/score.ts` — cardChoices, weekChoices, plannedChoices, weekOutcomeScore, weekScore, campaignScore, …
- `src/sim/sessionLog.ts` — createSessionLog, appendEntry, entriesFor, logStep, exportSessionLog, parseSessionLog, …
- `src/sim/skin/rules.ts` — newGame, neighborsOf, capacityOf, legalMoves, playMove, SkinTile, …
- `src/sim/life/bots.ts` — planPlacements, placeFitting, bestPlacements, playWeek, Placement, WeekPlan, …
- `src/sim/pathogens.ts` — isPathogenKindId, pathogenKind, wallOf, PathogenKindDef, Wall, PathogenForm, …
- `src/sim/campaignBots.ts` — thoughtfulPlay, playLifeWeek, playCampaign, CampaignPlan, DoctorPolicy, CampaignBot, …
- `src/sim/skin/boards.ts` — blockedOf, isConnected, boardById, pickBoard, SkinBoard, SKIN_SIZE, …
- `src/sim/skirmish.ts` — skirmishFromBattle, skinSkirmish, canReplay, hasBattleToShow, showsTissue, SkirmishOutcome, …
- `src/sim/battle/bots.ts` — playBattle, BotTurn, Bot, ChargeBot, BOTS, CHARGE_BOTS
- `src/sim/battle/inflammation.ts` — inflammationAt, inflammationChanges, tissueDamageFor, applyInflammation, TileHeat, InflammationCause
- `src/sim/battle/intents.ts` — landingBlockers, stallChance, generateIntents, initBattle, telegraph, TelegraphMark
- `src/sim/battle/resolve.ts` — applyOrders, turnProblems, resolveTurn, inflammationPreview, TurnResult, InflammationPreview
- `src/sim/battle/outcome.ts` — freePathogens, aliveInside, battleStatus, reservoirs, gradeOutcome
- `src/sim/rng.ts` — rngFromSeed, rngNext, rngInt, mulberry32, RngState
- `src/sim/life/events.ts` — eventDef, eventFor, EventDef, EVENT_IDS
- _…and 9 more files_

## Render (20 files)

- `src/render/playback.ts` — buildTimeline, beatProgress, createPlayback, ResolveStepSpan, Timeline, Playback, …
- `src/render/pieces.ts` — addBead, dotRadius, dotHalfExtent, dotSlots, NEUTROPHIL_COLOR, NEUTROPHIL_FLATTEN, …
- `src/render/viewTestKit.ts` — fakeScene, ownedBy, spriteMaterials, watchFreed, vec3, Disposable, …
- `src/render/cellShape.ts` — cellHash, cellOutline, outlineArea, Point2, CELL_POINTS
- `src/render/labels.ts` — setLabelBoost, labelMaterial, sizeLabel, labelSprite, LabelOptions
- `src/render/boardView.ts` — createBoardView, BoardView, BoardSource, ORDER_COLOR
- `src/render/launch.ts` — clientToNdc, hitPlane, Vec3
- `src/render/orderView.ts` — createOrderView, DoseMarks, OrderView
- `src/render/pathogenView.ts` — createPathogenView, PathogenView, KIND_COLOR
- `src/render/swarmView.ts` — createSwarmView, SwarmPose, SwarmView
- `src/render/tissueTexture.ts` — basePlaneUnits, createAuraTexture, createTissueTexture
- `src/render/auraView.ts` — createAuraView, AuraView
- `src/render/fxView.ts` — createFxView, FxView
- `src/render/granulomaView.ts` — createGranulomaView, GranulomaView
- `src/render/insetView.ts` — createInsetView, InsetView
- `src/render/playbackView.ts` — createPlaybackView, PlaybackView
- `src/render/scene.ts` — createScene, SceneContext
- `src/render/skinPieceView.ts` — createSkinPieceView, SkinPieceView
- `src/render/telegraphView.ts` — createTelegraphView, TelegraphView
- `src/render/motion.ts` — calm

## Ui (18 files)

- `src/ui/hud.ts` — createHud, chargeSetText, HudOrder, HudCharge, HudChargeOrder, HudChargeOrderCard, …
- `src/ui/outcome.ts` — skirmishCard, outcomeHeading, outcomeCardView, createOutcomeOverlay, tissueLost, START_NEXT, …
- `src/ui/help.ts` — createHelp, Help, HelpOptions, LIFE_SEEN_KEY, HELP_SEEN_KEYS, BATTLE_LINES, …
- `src/ui/lifePanel.ts` — slotAriaLabel, createLifePanel, LifeCardModel, LifeSlotModel, LifeSummaryModel, LifePanelModel, …
- `src/ui/cardStyle.ts` — cardAccent, cardTint, cardBadge, CardFamily, CARD_FAMILY, CARD_ICON
- `src/ui/debugPanel.ts` — createDebugPanel, DebugLoadout, SessionDebug, DebugPanelOptions, DebugPanel, DebugMode
- `src/ui/statusStrip.ts` — createStatusStrip, cellLabel, StatusCell, StatusModel, StatusStrip, StatusBar
- `src/ui/gameMenu.ts` — createGameMenu, GameMenuOptions, FacilitatorMenu, GameMenu
- `src/ui/interlude.ts` — createInterlude, ScoreCardModel, InterludeModel, Interlude
- `src/ui/menu.ts` — createMenu, MenuItem, MenuModel, Menu
- `src/ui/titleScene.ts` — createBoardBackdrop, wordmarkMarkup, createTitleScene, TitleScene
- `src/ui/broughtStrip.ts` — createBroughtStrip, BroughtView, BroughtStrip
- `src/ui/infoTip.ts` — createInfoTips, InfoTip, InfoTipFactory
- `src/ui/coachStrip.ts` — createCoachStrip, CoachStrip
- `src/ui/download.ts` — downloadText, copyText
- `src/ui/index.ts` — getUiRoot, getPanels
- `src/ui/probe.ts` — createProbe, Probe
- `src/ui/zoreoCorner.ts` — createZoreoCorner, ZoreoCorner

## Docs (1 files)

- `docs/specs/build-clinician-form.py` — underscore_field, convert, main

## Theme (1 files)

- `src/theme/palette.ts` — hex, applyCssTokens, PaletteName, PALETTE

---
_Back to [overview.md](./overview.md)_