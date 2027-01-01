import { useEffect, useState } from "react";
import { isNewer } from "@shared/version";

interface RelatedApp {
  platform: string;
  id?: string;
  version?: string;
}
type WithRelatedApps = Navigator & { getInstalledRelatedApps?(): Promise<RelatedApp[]> };

const APP_ID = "dev.lakshaysangwan.fit";
/** Later ones than this open links. An older one would leave the button without an effect. */
const LAST_WITHOUT_LINKS = "2.0.1";

export const opensLinks = (apps: RelatedApp[]) => apps.some(({ platform, id, version }) => platform === "play" && id === APP_ID && !!version && isNewer(version, LAST_WITHOUT_LINKS));

/** Whether this phone has a Fit app that the website can open. Only Chrome and its relatives can tell; elsewhere the answer stays no. */
export function useInstalledApp(): boolean {
  const [isInstalled, setInstalled] = useState(false);
  useEffect(() => {
    void (navigator as WithRelatedApps).getInstalledRelatedApps?.().then((apps) => setInstalled(opensLinks(apps)), () => undefined);
  }, []);
  return isInstalled;
}
