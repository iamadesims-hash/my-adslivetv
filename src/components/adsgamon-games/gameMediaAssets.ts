import aviatorCockpitSky from "../../assets/images/aviator_cockpit_sky_1796859224041.jpg";
import virtualStadiumFootball from "../../assets/images/virtual_stadium_football_1796859223909.jpg";
import virtualCourtBasketball from "../../assets/images/virtual_court_basketball_1796859224402.jpg";
import virtualTennisCourt from "../../assets/images/virtual_tennis_court_1796859224878.jpg";
import virtualF1Circuit from "../../assets/images/virtual_f1_circuit_1796859224816.jpg";
import casinoVelvetVault from "../../assets/images/casino_velvet_vault_1796859225323.jpg";
import whotReallifeTableFelt from "../../assets/images/whot_reallife_table_felt_1796922275276.jpg";
import whotNinjaDojoArena from "../../assets/images/whot_ninja_dojo_arena_1796922277306.jpg";
import whotCardBackClassic from "../../assets/images/whot_card_back_classic_1796922276955.jpg";
import whotCardBackNinja from "../../assets/images/whot_card_back_ninja_1796922276219.jpg";
import whotReallifeGameplayScene from "../../assets/images/whot_reallife_gameplay_scene_1796922280002.jpg";
import ludoRoyalMahoganyTable from "../../assets/images/ludo_royal_mahogany_table_1796923142130.jpg";
import ludoRoyalGoldArena from "../../assets/images/ludo_royal_gold_arena_1796923142584.jpg";
import ludoReallifeGameplayScene from "../../assets/images/ludo_reallife_gameplay_scene_1796923143690.jpg";
import ludoCarvedDiceCloseup from "../../assets/images/ludo_carved_dice_closeup_1796923143195.jpg";
import ludoHumanFingerTap from "../../assets/images/ludo_human_finger_tap_1796924153126.jpg";
import ludoTwoIvoryDiceBoard from "../../assets/images/ludo_two_ivory_dice_board_1796924153215.jpg";
import arcadeDiceHandAction from "../../assets/images/arcade_dice_hand_action_1796924154252.jpg";
import arcadeVaultMinesStage from "../../assets/images/arcade_vault_mines_stage_1796924154933.jpg";
import vsportsFootballActionHd from "../../assets/images/vsports_football_action_hd_1796990558937.jpg";
import vsportsBasketballActionHd from "../../assets/images/vsports_basketball_action_hd_1796990559429.jpg";
import vsportsTennisActionHd from "../../assets/images/vsports_tennis_action_hd_1796990559842.jpg";
import vsportsF1RaceActionHd from "../../assets/images/vsports_f1_race_action_hd_1796990561280.jpg";
import vsportsStadiumTunnelHd from "../../assets/images/vsports_stadium_tunnel_hd_1796990562431.jpg";
import vsportsGoalCelebrationHd from "../../assets/images/vsports_goal_celebration_hd_1796990562607.jpg";
import penaltyStadiumPitchHd from "../../assets/images/penalty_stadium_pitch_hd_1797095173952.jpg";
import penaltyStrikerPlayerHd from "../../assets/images/penalty_striker_player_hd_1797095174190.jpg";
import penaltyGoalkeeperHd from "../../assets/images/penalty_goalkeeper_hd_1797095173641.jpg";
import penaltyGoalCelebrationHd from "../../assets/images/penalty_goal_celebration_hd_1797095174084.jpg";
import penaltyKeeperSaveHd from "../../assets/images/penalty_keeper_save_hd_1797095177104.jpg";

export const GAME_BACKDROP_ASSETS = {
  aviatorSky: aviatorCockpitSky,
  footballStadium: virtualStadiumFootball,
  basketballCourt: virtualCourtBasketball,
  tennisCourt: virtualTennisCourt,
  f1Circuit: virtualF1Circuit,
  casinoFelt: casinoVelvetVault,
};

export const WHOT_HD_ASSETS = {
  reallifeTableFelt: whotReallifeTableFelt,
  ninjaDojoArena: whotNinjaDojoArena,
  cardBackClassic: whotCardBackClassic,
  cardBackNinja: whotCardBackNinja,
  reallifeGameplayScene: whotReallifeGameplayScene,
};

export const LUDO_HD_ASSETS = {
  mahoganyTable: ludoRoyalMahoganyTable,
  royalArena: ludoRoyalGoldArena,
  reallifeGameplayScene: ludoReallifeGameplayScene,
  carvedDiceCloseup: ludoCarvedDiceCloseup,
  humanFingerTap: ludoHumanFingerTap,
  twoIvoryDiceBoard: ludoTwoIvoryDiceBoard,
};

export const ARCADE_HD_ASSETS = {
  humanFingerTap: ludoHumanFingerTap,
  twoIvoryDiceBoard: ludoTwoIvoryDiceBoard,
  diceHandAction: arcadeDiceHandAction,
  vaultMinesStage: arcadeVaultMinesStage,
};

export const VSPORTS_HD_BROADCAST_ASSETS = {
  footballAction: vsportsFootballActionHd,
  basketballAction: vsportsBasketballActionHd,
  tennisAction: vsportsTennisActionHd,
  f1RaceAction: vsportsF1RaceActionHd,
  stadiumTunnel: vsportsStadiumTunnelHd,
  goalCelebration: vsportsGoalCelebrationHd,
};

export const PENALTY_HD_ASSETS = {
  stadiumPitch: penaltyStadiumPitchHd,
  strikerPlayer: penaltyStrikerPlayerHd,
  goalkeeper: penaltyGoalkeeperHd,
  goalCelebration: penaltyGoalCelebrationHd,
  keeperSave: penaltyKeeperSaveHd,
};

export type GameSfxKind =
  | "bet"
  | "tick"
  | "win"
  | "crash"
  | "kick"
  | "save"
  | "card"
  | "wheel"
  | "whistle"
  | "goal"
  | "buzzer"
  | "engine";

let sharedAudioCtx: AudioContext | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === "undefined") return null;
  const Ctor =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctor) return null;
  if (!sharedAudioCtx) {
    sharedAudioCtx = new Ctor();
  }
  if (sharedAudioCtx.state === "suspended") {
    sharedAudioCtx.resume().catch(() => {});
  }
  return sharedAudioCtx;
}

export function playGameSfx(kind: GameSfxKind, muted: boolean): void {
  if (muted) return;
  try {
    const ctx = getAudioContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    const tone = (
      freqStart: number,
      freqEnd: number,
      duration: number,
      type: OscillatorType = "sine",
      gainVal = 0.08,
      delay = 0
    ) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freqStart, now + delay);
      osc.frequency.exponentialRampToValueAtTime(Math.max(40, freqEnd), now + delay + duration);
      gain.gain.setValueAtTime(0.0001, now + delay);
      gain.gain.linearRampToValueAtTime(gainVal, now + delay + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + delay + duration);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + delay);
      osc.stop(now + delay + duration + 0.02);
    };

    switch (kind) {
      case "bet":
        tone(520, 760, 0.09, "triangle", 0.07);
        break;
      case "tick":
        tone(880, 720, 0.045, "sine", 0.045);
        break;
      case "wheel":
        tone(640, 420, 0.035, "triangle", 0.05);
        break;
      case "card":
        tone(340, 620, 0.07, "triangle", 0.06);
        break;
      case "kick":
        tone(170, 58, 0.16, "triangle", 0.12);
        break;
      case "save":
        tone(310, 140, 0.18, "triangle", 0.1);
        tone(160, 95, 0.22, "sawtooth", 0.05, 0.04);
        break;
      case "whistle":
        tone(2400, 2650, 0.14, "sine", 0.045);
        tone(2650, 2400, 0.14, "sine", 0.04, 0.15);
        break;
      case "win":
        tone(523.25, 523.25, 0.11, "triangle", 0.07, 0);
        tone(659.25, 659.25, 0.11, "triangle", 0.07, 0.09);
        tone(783.99, 1046.5, 0.22, "triangle", 0.09, 0.18);
        break;
      case "goal":
        tone(440, 880, 0.14, "sawtooth", 0.06, 0);
        tone(659.25, 987.77, 0.18, "triangle", 0.09, 0.08);
        tone(880, 1318.5, 0.28, "triangle", 0.09, 0.16);
        break;
      case "buzzer":
        tone(210, 185, 0.36, "sawtooth", 0.07);
        tone(420, 390, 0.32, "square", 0.04, 0.04);
        break;
      case "engine":
        tone(125, 360, 0.22, "sawtooth", 0.055);
        break;
      case "crash":
        tone(240, 55, 0.32, "sawtooth", 0.09);
        break;
    }
  } catch {
    // Ignore browser autoplay / audio failures cleanly
  }
}
