import { BOT_TIMEZONE } from "@shared/constants/config.constants.js";

import { runDailyGreeting } from "../greeting.service.js";
import { GREETING_CRON, GREETING_RETRY_DELAY_MS, GREETING_RETRY_ATTEMPTS } from "../greeting.constants.js";

import { ScheduledTask } from "@sapphire/plugin-scheduled-tasks";

declare module "@sapphire/plugin-scheduled-tasks" {
  interface ScheduledTasks {
    dailyGreeting: never;
  }
}

/** Every day at GREETING_HOUR: the greeting and the day's quest in each guild's bot channel. */
export class DailyGreetingTask extends ScheduledTask<"dailyGreeting"> {
  public constructor(context: ScheduledTask.LoaderContext, options: ScheduledTask.Options) {
    super(context, {
      ...options,
      name: "dailyGreeting",
      pattern: GREETING_CRON,
      timezone: BOT_TIMEZONE,
      customJobOptions: {
        attempts: GREETING_RETRY_ATTEMPTS,
        backoff: { type: "exponential", delay: GREETING_RETRY_DELAY_MS },
        removeOnComplete: 20,
        removeOnFail: 20,
      },
    });
  }

  public override async run(): Promise<void> {
    await runDailyGreeting();
  }
}
