import { z } from 'zod';
import { DEFAULT_DJ, DjSettingsSchema } from './dj.ts';

// "follower" is absent on purpose: chat messages carry no follow status (see docs/TWITCH_INTEGRATION.md)
export const ROLES = ['broadcaster', 'moderator', 'vip', 'subscriber', 'everyone'] as const;
export type Role = (typeof ROLES)[number];

export const PERMISSIONS = [
  'request', 'requestPlaylist', 'removeOwn', 'removeOthers', 'skipDirect', 'voteSkip',
  'pause', 'volume', 'clear', 'bypassLimits', 'bypassCooldown', 'priority',
] as const;
export type Permission = (typeof PERMISSIONS)[number];

export const COMMAND_IDS = [
  'request', 'skip', 'remove', 'removePlaylist', 'pause', 'resume', 'volume', 'clear',
  'queue', 'nowPlaying', 'top', 'help',
] as const;
export type CommandId = (typeof COMMAND_IDS)[number];

const commandName = z.string().regex(/^![\p{L}\p{N}_-]{1,24}$/u, 'comece com ! e use só letras, números, _ ou -').transform(s => s.toLowerCase());

const CommandSchema = z.object({
  enabled: z.boolean(),
  name: commandName,
  aliases: z.array(commandName).max(5),
  cooldownSec: z.number().int().min(0).max(3600),
  chatReply: z.boolean(),
  overlayNotify: z.boolean(),
});
export type CommandConfig = z.infer<typeof CommandSchema>;

const words = z.array(z.string().trim().min(1).max(100)).max(500);

const roles = z.array(z.enum(ROLES)).max(ROLES.length);
const PermissionsSchema = z.object({
  request: roles, requestPlaylist: roles, removeOwn: roles, removeOthers: roles, skipDirect: roles, voteSkip: roles,
  pause: roles, volume: roles, clear: roles, bypassLimits: roles, bypassCooldown: roles, priority: roles,
}) satisfies z.ZodType<Record<Permission, Role[]>>;
const CommandsSchema = z.object({
  request: CommandSchema, skip: CommandSchema, remove: CommandSchema, removePlaylist: CommandSchema,
  pause: CommandSchema, resume: CommandSchema, volume: CommandSchema, clear: CommandSchema,
  queue: CommandSchema, nowPlaying: CommandSchema, top: CommandSchema, help: CommandSchema,
}) satisfies z.ZodType<Record<CommandId, CommandConfig>>;

export const RulesSchema = z.object({
  requestsOpen: z.boolean(),
  maxPerUser: z.number().int().min(1).max(50),
  maxQueue: z.number().int().min(1).max(500),
  maxPlaylistItems: z.number().int().min(1).max(100),
  minDurationSec: z.number().int().min(0).max(3600),
  maxDurationSec: z.number().int().min(30).max(6 * 3600),
  votesToSkip: z.number().int().min(1).max(100),
  allowDuplicates: z.boolean(),
  blockedVideos: words,
  blockedUsers: words,
  blockedKeywords: words,
});
export type Rules = z.infer<typeof RulesSchema>;

/** what the streamer says after the wake word, and what goes to the chat from their account */
export const VoiceMessageSchema = z.object({ say: z.string().trim().min(2).max(30), text: z.string().trim().min(1).max(450).regex(/^[^\r\n]*$/, 'uma linha só') });
export type VoiceMessage = z.infer<typeof VoiceMessageSchema>;
export const MAX_VOICE_MESSAGES = 10;
export const DEFAULT_VOICE_MESSAGES: VoiceMessage[] = [
  { say: 'site', text: '💚💛 Quer música pelo chat, teclado e controle na tela da sua live? Conheça o Jamaica Studio 👉 https://jamaicarp.com 🎵🎮' },
];

export const MusicSettingsSchema = z.object({
  rules: RulesSchema,
  permissions: PermissionsSchema,
  commands: CommandsSchema,
  lyricsEnabled: z.boolean(),
  fallback: z.object({
    enabled: z.boolean(),
    playlistId: z.string().max(40).nullable(),
    shuffle: z.boolean(),
    // true: a chat request cuts the fallback track (legacy behaviour); false: waits for it to end
    interruptForRequests: z.boolean(),
  }),
  // empty queue and no backup playlist: keep going with songs similar to the last one. default: pages open since before it existed
  relatedWhenEmpty: z.boolean().default(false),
  pauseWhenHidden: z.boolean(),
  voiceMessages: z.array(VoiceMessageSchema).max(MAX_VOICE_MESSAGES).default(DEFAULT_VOICE_MESSAGES),
  dj: DjSettingsSchema.default(DEFAULT_DJ),
}).superRefine((s, ctx) => {
  const seen = new Map<string, string>();
  for (const id of COMMAND_IDS) {
    for (const n of [s.commands[id].name, ...s.commands[id].aliases]) {
      const other = seen.get(n);
      if (other && other !== id) ctx.addIssue({ code: 'custom', path: ['commands', id], message: `${n} já é usado por outro comando` });
      seen.set(n, id);
    }
  }
});
export type MusicSettings = z.infer<typeof MusicSettingsSchema>;

const cmd = (name: string, aliases: string[], cooldownSec = 0, chatReply = true): CommandConfig =>
  ({ enabled: true, name, aliases, cooldownSec, chatReply, overlayNotify: true });

const MODS: Role[] = ['broadcaster', 'moderator', 'vip'];  // "mod" in the legacy widget = dono + mod + VIP

export const DEFAULT_MUSIC_SETTINGS: MusicSettings = {
  rules: {
    requestsOpen: true, maxPerUser: 3, maxQueue: 100, maxPlaylistItems: 25,
    minDurationSec: 0, maxDurationSec: 600, votesToSkip: 3, allowDuplicates: false,
    blockedVideos: [], blockedUsers: [], blockedKeywords: [],
  },
  permissions: {
    request: ['everyone'], requestPlaylist: ['everyone'], removeOwn: ['everyone'],
    removeOthers: MODS, skipDirect: ['broadcaster', 'moderator', 'vip'], voteSkip: ['everyone'],
    pause: MODS, volume: MODS, clear: MODS, bypassLimits: MODS, bypassCooldown: MODS, priority: [],
  },
  commands: {
    request: cmd('!musica', ['!música', '!sr']),
    skip: cmd('!pular', ['!skip']),
    remove: cmd('!remover', []),
    removePlaylist: cmd('!removerplaylist', []),
    pause: cmd('!pausar', ['!pause']),
    resume: cmd('!continuar', ['!play']),
    volume: cmd('!volume', ['!vol']),
    clear: cmd('!limpar', []),
    queue: cmd('!fila', [], 30),
    nowPlaying: cmd('!tocando', [], 15),
    top: cmd('!top', [], 30),
    help: cmd('!ajuda', [], 60),
  },
  lyricsEnabled: false,
  fallback: { enabled: false, playlistId: null, shuffle: true, interruptForRequests: true },
  relatedWhenEmpty: false,
  pauseWhenHidden: false,
  voiceMessages: DEFAULT_VOICE_MESSAGES,
  dj: DEFAULT_DJ,
};

export const ROLE_LABEL: Record<Role, string> = {
  broadcaster: 'Dono do canal', moderator: 'Moderador', vip: 'VIP', subscriber: 'Inscrito', everyone: 'Todos',
};
export const PERMISSION_LABEL: Record<Permission, string> = {
  request: 'Pedir música', requestPlaylist: 'Pedir playlist', removeOwn: 'Remover próprio pedido',
  removeOthers: 'Remover pedidos de outros', skipDirect: 'Pular direto', voteSkip: 'Votar para pular',
  pause: 'Pausar', volume: 'Alterar volume', clear: 'Limpar fila', bypassLimits: 'Ignorar limites de pedidos',
  bypassCooldown: 'Ignorar cooldown', priority: 'Prioridade na fila',
};
export const COMMAND_LABEL: Record<CommandId, string> = {
  request: 'Pedir música', skip: 'Votar / pular', remove: 'Remover próprio pedido', removePlaylist: 'Remover playlist',
  pause: 'Pausar / continuar', resume: 'Continuar', volume: 'Volume', clear: 'Limpar fila',
  queue: 'Consultar fila', nowPlaying: 'Música atual', top: 'Ranking', help: 'Ajuda',
};
