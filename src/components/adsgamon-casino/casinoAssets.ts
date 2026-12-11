import casinoSalonHero from "../../assets/images/casino_salon_hero_lounge_1796989297706.jpg";
import casinoRouletteWheel from "../../assets/images/casino_roulette_mahogany_wheel_1796989296684.jpg";
import casinoBlackjackFelt from "../../assets/images/casino_blackjack_felt_dealer_1796989297473.jpg";
import casinoSicboDice from "../../assets/images/casino_sicbo_dice_table_1796989299332.jpg";
import casinoVipSlots from "../../assets/images/casino_vip_slots_arcade_1796989298216.jpg";
import casinoGameShowStudio from "../../assets/images/casino_gameshow_studio_wheel_1796989301164.jpg";
import { CasinoBackdropKey } from "./types";

export const CASINO_BACKDROPS: Record<CasinoBackdropKey, string> = {
  salon: casinoSalonHero,
  roulette: casinoRouletteWheel,
  blackjack: casinoBlackjackFelt,
  sicbo: casinoSicboDice,
  slots: casinoVipSlots,
  gameshow: casinoGameShowStudio,
};

let sharedAudioCtx: AudioContext | null = null;

function getAudioCtx(): AudioContext | null {
  if (typeof window === "undefined") return null;
  if (!sharedAudioCtx) {
    const Ctor =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (Ctor) sharedAudioCtx = new Ctor();
  }
  if (sharedAudioCtx?.state === "suspended") {
    sharedAudioCtx.resume().catch(() => {});
  }
  return sharedAudioCtx;
}

export function playCasinoSfx(kind: "chip" | "deal" | "spin" | "win" | "loss", muted = false) {
  if (muted) return;
  try {
    const ctx = getAudioCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.connect(gain);
    gain.connect(ctx.destination);

    if (kind === "chip") {
      osc.type = "triangle";
      osc.frequency.setValueAtTime(1450, now);
      osc.frequency.exponentialRampToValueAtTime(920, now + 0.06);
      gain.gain.setValueAtTime(0.08, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.07);
      osc.start(now);
      osc.stop(now + 0.08);
    } else if (kind === "deal") {
      osc.type = "sine";
      osc.frequency.setValueAtTime(520, now);
      osc.frequency.exponentialRampToValueAtTime(760, now + 0.07);
      gain.gain.setValueAtTime(0.06, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.08);
      osc.start(now);
      osc.stop(now + 0.09);
    } else if (kind === "spin") {
      osc.type = "sawtooth";
      osc.frequency.setValueAtTime(240, now);
      osc.frequency.exponentialRampToValueAtTime(640, now + 0.18);
      gain.gain.setValueAtTime(0.05, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.19);
      osc.start(now);
      osc.stop(now + 0.2);
    } else if (kind === "win") {
      osc.type = "triangle";
      osc.frequency.setValueAtTime(587.33, now);
      osc.frequency.setValueAtTime(783.99, now + 0.08);
      osc.frequency.setValueAtTime(1046.5, now + 0.16);
      gain.gain.setValueAtTime(0.11, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.36);
      osc.start(now);
      osc.stop(now + 0.37);
    } else {
      osc.type = "sine";
      osc.frequency.setValueAtTime(240, now);
      osc.frequency.exponentialRampToValueAtTime(140, now + 0.18);
      gain.gain.setValueAtTime(0.06, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.2);
      osc.start(now);
      osc.stop(now + 0.21);
    }
  } catch {
    // Ignore audio context autoplay guard
  }
}
