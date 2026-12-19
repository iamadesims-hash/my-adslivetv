import afrobeatsStage from "../../assets/images/music_hero_afrobeats_stage_1797606037398.jpg";
import lagosGold from "../../assets/images/music_cover_lagos_gold_1797606037704.jpg";
import amapianoNight from "../../assets/images/music_cover_amapiano_night_1797606040566.jpg";
import hiphopCrown from "../../assets/images/music_cover_hiphop_crown_1797606041719.jpg";
import studioSession from "../../assets/images/music_video_studio_session_1797606039236.jpg";

export const MUSIC_LOCAL_ASSETS: Record<string, string> = {
  afrobeatsStage,
  lagosGold,
  amapianoNight,
  hiphopCrown,
  studioSession,
};

export function resolveMusicCoverSrc(coverUrl?: string, coverAsset?: string): string {
  if (coverUrl && /^https?:\/\//i.test(coverUrl.trim())) {
    return coverUrl.trim();
  }
  if (coverAsset && MUSIC_LOCAL_ASSETS[coverAsset]) {
    return MUSIC_LOCAL_ASSETS[coverAsset];
  }
  return lagosGold;
}

export function resolveMusicBackdropSrc(
  backdropUrl?: string,
  backdropAsset?: string,
  coverAsset?: string,
  coverUrl?: string
): string {
  if (backdropUrl && /^https?:\/\//i.test(backdropUrl.trim())) {
    return backdropUrl.trim();
  }
  if (backdropAsset && MUSIC_LOCAL_ASSETS[backdropAsset]) {
    return MUSIC_LOCAL_ASSETS[backdropAsset];
  }
  if (coverUrl && /^https?:\/\//i.test(coverUrl.trim())) {
    return coverUrl.trim();
  }
  if (coverAsset && MUSIC_LOCAL_ASSETS[coverAsset]) {
    return MUSIC_LOCAL_ASSETS[coverAsset];
  }
  return afrobeatsStage;
}
