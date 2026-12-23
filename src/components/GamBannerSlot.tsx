import { useEffect, useId } from "react";
import { IS_NATIVE_APP, WEB_ADS_CONFIG } from "../config/ads";

type GptSlot = {
  addService: (service: unknown) => unknown;
};

type GptPubAds = {
  enableSingleRequest: () => void;
};

type GptApi = {
  cmd: Array<() => void>;
  defineSlot?: (
    path: string,
    sizes: [number, number][] | [number, number],
    divId: string
  ) => GptSlot | null;
  pubads?: () => GptPubAds;
  enableServices?: () => void;
  display?: (divId: string) => void;
  destroySlots?: (slots?: GptSlot[]) => void;
};

let pubAdsConfigured = false;

export function GamBannerSlot({
  unitName = WEB_ADS_CONFIG.gamBannerUnit,
}: {
  unitName?: string;
}) {
  const slotId = useId().replace(/:/g, "");
  const divId = `gpt-slot-${slotId}`;

  useEffect(() => {
    if (IS_NATIVE_APP || !WEB_ADS_CONFIG.gamNetworkCode) return;
    const googletag = (window as unknown as { googletag?: GptApi }).googletag;
    if (!googletag) return;

    let definedSlot: GptSlot | null = null;
    const slotPath = `/${WEB_ADS_CONFIG.gamNetworkCode}/${unitName}`;

    googletag.cmd.push(() => {
      const pubads = googletag.pubads?.();
      if (!pubads) return;

      if (!pubAdsConfigured) {
        pubads.enableSingleRequest();
        googletag.enableServices?.();
        pubAdsConfigured = true;
      }

      definedSlot =
        googletag.defineSlot?.(
          slotPath,
          [
            [728, 90],
            [320, 50],
            [300, 250],
          ],
          divId
        ) ?? null;

      if (definedSlot) {
        definedSlot.addService(pubads);
        googletag.display?.(divId);
      }
    });

    return () => {
      if (definedSlot) {
        googletag.destroySlots?.([definedSlot]);
      }
    };
  }, [divId, unitName]);

  if (IS_NATIVE_APP || !WEB_ADS_CONFIG.gamNetworkCode) return null;

  return (
    <div className="w-full flex justify-center my-2">
      <div id={divId} />
    </div>
  );
}
