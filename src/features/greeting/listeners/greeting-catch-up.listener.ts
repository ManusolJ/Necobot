import { logger } from "@infrastructure/config/logger.config.js";

import { nowInBotZone } from "@shared/utils/calendar.util.js";

import { GREETING_HOUR } from "../greeting.constants.js";
import { runDailyGreeting } from "../greeting.service.js";

import { Events, Listener } from "@sapphire/framework";

/** On boot after GREETING_HOUR, greets and starts today's quest in case the bot was down when the cron fired. */
export class GreetingCatchUpListener extends Listener<typeof Events.ClientReady> {
  public constructor(context: Listener.LoaderContext, options: Listener.Options) {
    super(context, { ...options, event: Events.ClientReady, once: true });
  }

  public override async run(): Promise<void> {
    const now = nowInBotZone();

    if (now.hour < GREETING_HOUR) {
      logger.debug({ hour: now.hour }, "Booted before the greeting hour; leaving it to the cron");
      return;
    }

    try {
      await runDailyGreeting(now);
    } catch (error) {
      logger.error({ err: error }, "Greeting catch-up failed");
    }
  }
}
