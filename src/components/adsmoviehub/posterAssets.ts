import orbitalHero from "../../assets/images/movie_hero_orbital_1796783868649.jpg";
import lagosAction from "../../assets/images/movie_poster_lagos_action_1796783869450.jpg";
import crownDrama from "../../assets/images/movie_poster_crown_drama_1796783869746.jpg";
import blueMeridian from "../../assets/images/series_poster_blue_meridian_1796783869702.jpg";
import vaultHeist from "../../assets/images/movie_poster_vault_heist_1796783870393.jpg";
import stadiumDocu from "../../assets/images/series_poster_stadium_docu_1796783870361.jpg";

export const CINEMA_POSTER_ASSETS: Record<string, string> = {
  orbital: orbitalHero,
  lagos: lagosAction,
  crown: crownDrama,
  meridian: blueMeridian,
  vault: vaultHeist,
  stadium: stadiumDocu,
};

export function resolvePosterSrc(posterUrl?: string, posterAsset?: string): string {
  if (posterUrl && /^https?:\/\//i.test(posterUrl.trim())) {
    return posterUrl.trim();
  }
  if (posterAsset && CINEMA_POSTER_ASSETS[posterAsset]) {
    return CINEMA_POSTER_ASSETS[posterAsset];
  }
  return lagosAction;
}

export function resolveBackdropSrc(backdropUrl?: string, backdropAsset?: string, posterAsset?: string): string {
  if (backdropUrl && /^https?:\/\//i.test(backdropUrl.trim())) {
    return backdropUrl.trim();
  }
  if (backdropAsset && CINEMA_POSTER_ASSETS[backdropAsset]) {
    return CINEMA_POSTER_ASSETS[backdropAsset];
  }
  if (posterAsset && CINEMA_POSTER_ASSETS[posterAsset]) {
    return CINEMA_POSTER_ASSETS[posterAsset];
  }
  return orbitalHero;
}
