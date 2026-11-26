import { warmUpVision } from "../vision.service.js";

import { Events, Listener } from "@sapphire/framework";

/** Loads the image model and encodes the tag prompts on boot, so the first scan is not slow. */
export class VisionWarmupListener extends Listener<typeof Events.ClientReady> {
  public constructor(context: Listener.LoaderContext, options: Listener.Options) {
    super(context, { ...options, event: Events.ClientReady, once: true });
  }

  public override async run(): Promise<void> {
    await warmUpVision();
  }
}
