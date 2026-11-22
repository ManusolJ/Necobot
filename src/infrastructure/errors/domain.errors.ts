import { AppError } from "./app-error.js";

export class GuildSettingsPersistError extends AppError {
  public constructor(guildId: string, cause?: unknown) {
    super("guild_settings_persist_failed", { context: { guildId }, cause });
  }
}

export class GuildNotConfiguredError extends AppError {
  public constructor(guildId: string) {
    super("guild_not_configured", { context: { guildId } });
  }
}

export class GuildUserPersistError extends AppError {
  public constructor(guildId: string, userId: string, cause?: unknown) {
    super("guild_user_persist_failed", { context: { guildId, userId }, cause });
  }
}

export class BotPermissionsNotVerified extends AppError {
  public constructor() {
    super("bot_permission_not_verified");
  }
}

export class BotPermissionNotEnough extends AppError {
  public constructor(channelId: string) {
    super("bot_permission_not_enough", { context: { channelId } });
  }
}

export class BotCannotCleanChannel extends AppError {
  public constructor(channelId: string) {
    super("bot_cannot_clean_channel", { context: { channelId } });
  }
}

export class MemberCannotCleanChannel extends AppError {
  public constructor(channelId: string, userId: string) {
    super("member_cannot_clean_channel", { context: { channelId, userId } });
  }
}

export class CleanStartMessageNotFound extends AppError {
  public constructor(channelId: string, messageId: string) {
    super("clean_start_message_not_found", { context: { channelId, messageId } });
  }
}

export class ArchiveChannelUnavailable extends AppError {
  public constructor(guildId: string, channelId: string) {
    super("archive_channel_unavailable", { context: { guildId, channelId } });
  }
}

export class GuildChannelPersistError extends AppError {
  public constructor(guildId: string, purpose: string, cause?: unknown) {
    super("guild_channel_persist_failed", { context: { guildId, purpose }, cause });
  }
}

export class UserNotInVoiceError extends AppError {
  public constructor(userId: string) {
    super("user_not_in_voice", { context: { userId } });
  }
}

export class BotVoiceBusyError extends AppError {
  public constructor(guildId: string) {
    super("bot_voice_busy", { context: { guildId } });
  }
}

export class BotVoicePermissionError extends AppError {
  public constructor(channelId: string) {
    super("bot_voice_permission_not_enough", { context: { channelId } });
  }
}

export class InvalidImageAttachmentError extends AppError {
  public constructor(attachmentId: string, contentType: string) {
    super("invalid_image_attachment", { context: { attachmentId, contentType } });
  }
}

export class ImageTooLargeError extends AppError {
  public constructor(attachmentId: string, size: number) {
    super("image_too_large", { context: { attachmentId, size } });
  }
}

export class TargetIsExcluded extends AppError {
  public constructor(guildId: string, targetId: string) {
    super("target_excluded", { context: { guildId, targetId } });
  }
}

export class CopypastaFetchError extends AppError {
  public constructor(subreddit: string) {
    super("copypasta_fetch_failed", { context: { subreddit } });
  }
}

export class CopypastaDeliveryError extends AppError {
  public constructor(postId: string, channels: number) {
    super("copypasta_delivery_failed", { context: { postId, channels } });
  }
}

export class GameSessionPersistError extends AppError {
  public constructor(context: { guildId: string; sessionId?: number }, cause?: unknown) {
    super("game_session_persist_failed", { context, cause });
  }
}
