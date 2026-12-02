import { Env, EnvSchema, IsDiscordId, IsOptional, SpraxiumBaseEnv } from '@spraxium/env';

@EnvSchema()
export class AppEnv extends SpraxiumBaseEnv {
  @Env('WELCOME_CHANNEL_ID', { secret: false })
  @IsDiscordId()
  @IsOptional()
  welcomeChannelId?: string;
}
