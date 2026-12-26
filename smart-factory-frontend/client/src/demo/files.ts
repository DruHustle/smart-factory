import cabinet from "../../../fixtures/equipment/factory/control-cabinet/model.glb?url";
import conveyor from "../../../fixtures/equipment/factory/conveyor/model.glb?url";
import robot from "../../../fixtures/equipment/factory/robot-arm/model.glb?url";
import tank from "../../../fixtures/equipment/factory/storage-tank/model.glb?url";
import gateway from "../../../fixtures/equipment/raspberry-pi-4b/model.glb?url";
import { authoredAssets } from "@shared/authored-assets";

const reference = (slug: string) => `/api/equipment/reference/${slug}/model`;

/**
 * The floor asks for its reference models by these addresses. In the demo each one
 * is answered with the same open model shipped as an ordinary file of this site.
 */
export const demoModelFiles: Record<string, string> = {
  [reference("control-cabinet")]: cabinet,
  [reference("conveyor")]: conveyor,
  [reference("robot-arm")]: robot,
  [reference("storage-tank")]: tank,
  [reference("raspberry-pi-4b")]: gateway,
  ...Object.fromEntries(
    authoredAssets.map((asset) => [
      reference(asset.slug),
      asset.models.compact.url,
    ]),
  ),
};
