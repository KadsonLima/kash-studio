import { PRESENTATION_IDS, type ComponentType, type Presentation, type WidgetComponent, type WidgetDesign } from './design.ts';

type Look = {
  name: string;
  description: string;
  palette: WidgetDesign['palette'];
  font: WidgetComponent['text']['font'];
  italic: boolean;
  skew: number;
  radius: number;
  stripes: boolean;
  panelColors: string[];   // fill of the main card
  border: string;
  barGlow: boolean;
  scale?: number;          // text size factor, for fonts much wider or narrower than Inter
};

// The first three come from the legacy CSS (legacy/*.html); Dragão got white text, red on red was hard to read
export const THEMES = {
  classic: {
    name: 'Clássico', description: 'Preto e grafite com destaques dourados e cantos arredondados.',
    palette: { accent: '#FFBF00', accent2: '#E5A000', text: '#F5F5F5', dim: '#A8A8A8', bg: '#121212', surface: '#1E1E1E' },
    font: 'Inter', italic: false, skew: 0, radius: 14, stripes: false, panelColors: ['$bg'], border: '$surface', barGlow: false,
  },
  dragao: {
    name: 'Dragão', description: 'Preto e vermelho, formas inclinadas e linhas de velocidade.',
    palette: { accent: '#FF6675', accent2: '#F0485C', text: '#FFFFFF', dim: '#E3A9B0', bg: '#0B0708', surface: '#260A0F' },
    font: 'Barlow Semi Condensed', italic: true, skew: -9, radius: 4, stripes: true, panelColors: ['#0B0708', '#17070B', '#3C0913'], border: '#E018308C', barGlow: true,
  },
  reborn: {  // id kept: saved widgets use it
    name: 'Oceano', description: 'Azul-escuro e branco, esportivo e moderno.',
    palette: { accent: '#FFFFFF', accent2: '#6EC1FF', text: '#FFFFFF', dim: '#B0C4E8', bg: '#0A1838', surface: '#16295C' },
    font: 'Barlow Semi Condensed', italic: true, skew: -9, radius: 4, stripes: true, panelColors: ['#0A1838', '#0E2250', '#133377'], border: '#6EC1FF38', barGlow: true,
  },
  neon: {
    name: 'Neon', description: 'Roxo-escuro com ciano e rosa, letras futuristas.',
    palette: { accent: '#22E6FF', accent2: '#FF7AD9', text: '#F4F1FF', dim: '#B9AFDD', bg: '#0D0821', surface: '#231547' },
    font: 'Orbitron', italic: false, skew: 0, radius: 10, stripes: false, panelColors: ['#0D0821', '#1B0F3F'], border: '#22E6FF66', barGlow: true, scale: 0.8,
  },
  roxo: {
    name: 'Roxo', description: 'Combina com a Twitch: grafite e lilás, limpo e arredondado.',
    palette: { accent: '#BF94FF', accent2: '#B083FF', text: '#FFFFFF', dim: '#BDB3D1', bg: '#17121F', surface: '#2C2140' },
    font: 'Inter', italic: false, skew: 0, radius: 18, stripes: false, panelColors: ['$bg'], border: '$surface', barGlow: false,
  },
  ouro: {
    name: 'Ouro', description: 'Azul-marinho e dourado, elegante.',
    palette: { accent: '#E0B75E', accent2: '#CDAE79', text: '#F6F1E6', dim: '#AEB4C4', bg: '#0A0F19', surface: '#1C273D' },
    font: 'Inter', italic: false, skew: 0, radius: 6, stripes: false, panelColors: ['#0A0F19', '#121B2D'], border: '#E0B75E66', barGlow: false,
  },
  arcade: {
    name: 'Arcade', description: 'Fliperama: verde, amarelo e letras de pixel.',
    palette: { accent: '#7CFF6B', accent2: '#FFE14D', text: '#F2FFF0', dim: '#A6C9A2', bg: '#0A120A', surface: '#1E331D' },
    font: 'Press Start 2P', italic: false, skew: 0, radius: 0, stripes: false, panelColors: ['$bg'], border: '$accent', barGlow: false, scale: 0.6,
  },
  poster: {
    name: 'Pôster', description: 'Marrom-escuro e laranja, letras altas de cartaz.',
    palette: { accent: '#FF8A47', accent2: '#FFB27D', text: '#FFF7EC', dim: '#CDBFB0', bg: '#1A1410', surface: '#3A2B21' },
    font: 'Bebas Neue', italic: false, skew: 0, radius: 4, stripes: false, panelColors: ['$bg'], border: '$surface', barGlow: false, scale: 1.2,
  },
  claro: {
    name: 'Claro', description: 'Fundo branco e texto escuro, para lives de visual leve.',
    palette: { accent: '#0B6B63', accent2: '#0B6B63', text: '#16181D', dim: '#545A66', bg: '#FFFFFF', surface: '#E3E7ED' },
    font: 'Inter', italic: false, skew: 0, radius: 16, stripes: false, panelColors: ['$bg'], border: '$surface', barGlow: false,
  },
} satisfies Record<string, Look>;
export type ThemeId = keyof typeof THEMES;
export const THEME_IDS = Object.keys(THEMES) as ThemeId[];
export const PRESENTATIONS: Record<Presentation, { name: string; description: string }> = {
  full: { name: 'Completo', description: 'Ranking em cima, vídeo grande e espaço para a letra.' },
  wide: { name: 'Faixa larga', description: 'Vídeo, música e as próximas da fila, lado a lado.' },
  vertical: { name: 'Vertical', description: 'Card em pé, para o canto da tela.' },
  spotlight: { name: 'Quem pediu', description: 'Destaca a pessoa que escolheu a música.' },
  cinema: { name: 'Cinema', description: 'Vídeo bem grande com os dados embaixo.' },
  queue: { name: 'Fila', description: 'Card em pé com as próximas cinco músicas.' },
  footer: { name: 'Rodapé', description: 'Ocupa a largura toda, na parte de baixo da tela.' },
  compact: { name: 'Compacto', description: 'Card pequeno com o essencial.' },
  minimal: { name: 'Minimalista', description: 'Sem fundo: só o vídeo e o texto.' },
};
/** designs store free ids (older or custom ones too): fall back to something that exists */
export const asThemeId = (id: string): ThemeId => (Object.hasOwn(THEMES, id) ? (id as ThemeId) : 'classic');
export const asPresentation = (id: string): Presentation => PRESENTATION_IDS.find(p => p === id) ?? 'full';

let seq = 0;
function comp(look: Look, type: ComponentType, name: string, x: number, y: number, w: number, h: number,
              over: { box?: Partial<WidgetComponent['box']>; text?: Partial<WidgetComponent['text']>; props?: WidgetComponent['props']; showWhen?: WidgetComponent['showWhen'] } = {}): WidgetComponent {
  return {
    id: `${type}-${++seq}`, type, name, x, y, w, h, rotation: 0, opacity: 1, visible: true, locked: false,
    showWhen: over.showWhen ?? 'always', enter: 'fade',
    box: {
      fill: { kind: 'none', colors: ['$bg'], angle: 100, stripes: false },
      borderColor: 'transparent', borderWidth: 0, radius: 0, skew: 0, padding: 0, shadow: false, glow: false,
      ...over.box,
    },
    text: {
      font: look.font, size: 16, weight: 600, color: '$text', highlight: '$accent', italic: look.italic, uppercase: false,
      align: 'left', letterSpacing: 0, maxLines: 1, shadow: false, outline: false,
      ...over.text,
      ...(look.scale && { size: Math.max(9, Math.round((over.text?.size ?? 16) * look.scale)) }),
    },
    props: over.props ?? {},
  };
}

function strip(look: Look): Partial<WidgetComponent['box']> {
  const fill = look.panelColors.length > 1
    ? { kind: 'linear' as const, colors: look.panelColors as WidgetComponent['box']['fill']['colors'], angle: 100, stripes: look.stripes }
    : { kind: 'solid' as const, colors: ['$bg' as const], angle: 0, stripes: false };
  return { fill, radius: look.stripes ? 3 : 10, skew: look.skew, padding: 10 };
}

export function buildPreset(themeId: ThemeId, presentation: Presentation = 'full'): WidgetDesign {
  seq = 0;
  const look: Look = THEMES[themeId];
  const panelBox: Partial<WidgetComponent['box']> = {
    ...strip(look), borderColor: look.border as WidgetComponent['box']['borderColor'], borderWidth: 1,
    radius: look.radius, padding: 0, skew: look.skew,
  };
  const label = { size: 12, weight: 700, letterSpacing: look.italic ? 3.6 : 2.4, color: '$accent2' as const, uppercase: true };
  const titleT = { size: look.italic ? 27 : 24, weight: look.italic ? 800 : 700, maxLines: 2 };
  const bar = { box: { fill: { kind: 'solid' as const, colors: ['$surface' as const], angle: 0, stripes: false }, radius: look.skew ? 0 : 2, skew: look.skew ? -30 : 0, glow: look.barGlow },
                props: { barColor: '$accent' as const, shimmer: look.barGlow } };
  const dim = { size: 15, color: '$dim' as const, weight: 500 };

  const base = { version: 1 as const, themeId, palette: look.palette,
    states: { hideWhenIdle: false, idleTitle: 'Mande !musica + nome ou link da música', idleSubtitle: 'e sua música entra na fila' } };

  // shapes below: tall ones drop the slant, which would push a tall card far to the side
  const straight = { box: { ...panelBox, skew: 0 } };
  const screen = (radius = look.radius): { box: Partial<WidgetComponent['box']> } => ({ box: { radius, fill: { kind: 'solid', colors: ['$surface'], angle: 0, stripes: false } } });
  const line = { ...bar, box: { ...bar.box, skew: 0 } };
  const round = { box: { fill: { kind: 'solid' as const, colors: ['$accent' as const], angle: 0, stripes: false }, radius: 100 }, text: { color: '$bg' as const, weight: 700, align: 'center' as const } };
  const right = { ...dim, size: 13, align: 'right' as const };
  const toast = { text: { size: 14, weight: 600, color: '$bg' as const } };
  const next = (x: number, y: number, w: number, h: number, count: number) => [
    comp(look, 'text', 'Título da fila', x, y, w, 18, { text: label, props: { content: 'A seguir' } }),
    comp(look, 'upNext', 'Próximas músicas', x, y + 26, w, h - 26, { text: { size: 14, weight: 500 }, props: { count } }),
  ];

  if (presentation === 'wide') {
    return { ...base, presentation, canvas: { width: 920, height: 320 }, components: [
      comp(look, 'panel', 'Fundo do card', 24, 16, 872, 224, { box: panelBox }),
      comp(look, 'video', 'Player de vídeo', 44, 28, 356, 200, { box: { ...screen(look.skew ? 0 : 8).box, skew: look.skew ? -4.5 : 0 } }),
      comp(look, 'status', 'Indicador de reprodução', 420, 38, 244, 18, { text: label }),
      comp(look, 'title', 'Título da música', 420, 60, 244, 60, { text: { ...titleT, size: 22 } }),
      comp(look, 'artist', 'Artista', 420, 124, 244, 20, { text: dim }),
      comp(look, 'avatar', 'Avatar de quem pediu', 420, 154, 32, 32, round),
      comp(look, 'requester', 'Solicitante', 460, 160, 204, 20, { text: dim }),
      comp(look, 'progress', 'Barra de progresso', 420, 208, 244, 4, bar),
      comp(look, 'panel', 'Divisória', 682, 36, 2, 184, { box: { fill: { kind: 'solid', colors: ['$surface'], angle: 0, stripes: false } } }),
      ...next(700, 38, 172, 180, 5),
      comp(look, 'notifications', 'Notificações', 24, 248, 872, 72, toast),
    ] };
  }
  if (presentation === 'vertical') {
    return { ...base, presentation, canvas: { width: 400, height: 430 }, components: [
      comp(look, 'panel', 'Fundo do card', 16, 16, 368, 334, straight),
      comp(look, 'video', 'Player de vídeo', 16, 16, 368, 207, screen()),
      comp(look, 'progress', 'Barra de progresso', 16, 223, 368, 4, line),
      comp(look, 'title', 'Título da música', 32, 238, 336, 52, { text: { ...titleT, size: 21 } }),
      comp(look, 'artist', 'Artista', 32, 292, 336, 20, { text: dim }),
      comp(look, 'requester', 'Solicitante', 32, 318, 226, 20, { text: { ...dim, size: 14 } }),
      comp(look, 'time', 'Tempo', 258, 318, 110, 20, { text: right, props: { timeMode: 'both' } }),
      comp(look, 'notifications', 'Notificações', 16, 358, 368, 72, toast),
    ] };
  }
  if (presentation === 'spotlight') {
    return { ...base, presentation, canvas: { width: 400, height: 460 }, components: [
      comp(look, 'panel', 'Fundo do card', 16, 16, 368, 364, straight),
      comp(look, 'panel', 'Faixa de quem pediu', 16, 16, 368, 68, { box: { fill: { kind: 'solid', colors: ['$surface'], angle: 0, stripes: false }, radius: look.radius } }),
      comp(look, 'avatar', 'Avatar de quem pediu', 30, 28, 44, 44, round),
      comp(look, 'requester', 'Solicitante', 88, 28, 280, 24, { text: { size: 18, weight: 700 } }),
      comp(look, 'requesterStats', 'Pedidos e posição', 88, 52, 280, 18, { text: { ...dim, size: 13 } }),
      comp(look, 'video', 'Player de vídeo', 16, 88, 368, 207, screen(0)),
      comp(look, 'title', 'Título da música', 32, 304, 336, 50, { text: { ...titleT, size: 20 } }),
      comp(look, 'progress', 'Barra de progresso', 32, 362, 336, 4, line),
      comp(look, 'notifications', 'Notificações', 16, 388, 368, 72, toast),
    ] };
  }
  if (presentation === 'cinema') {
    return { ...base, presentation, canvas: { width: 672, height: 536 }, components: [
      comp(look, 'panel', 'Fundo do card', 16, 16, 640, 440, straight),
      comp(look, 'video', 'Player de vídeo', 16, 16, 640, 360, screen()),
      comp(look, 'progress', 'Barra de progresso', 16, 376, 640, 4, line),
      comp(look, 'title', 'Título da música', 32, 390, 400, 30, { text: { ...titleT, size: 22, maxLines: 1 } }),
      comp(look, 'artist', 'Artista', 32, 422, 400, 22, { text: dim }),
      comp(look, 'requester', 'Solicitante', 440, 394, 200, 22, { text: { ...dim, align: 'right' } }),
      comp(look, 'time', 'Tempo', 440, 424, 200, 18, { text: right, props: { timeMode: 'both' } }),
      comp(look, 'notifications', 'Notificações', 16, 464, 640, 72, toast),
    ] };
  }
  if (presentation === 'queue') {
    return { ...base, presentation, canvas: { width: 420, height: 588 }, components: [
      comp(look, 'panel', 'Fundo do card', 16, 16, 388, 492, straight),
      comp(look, 'video', 'Player de vídeo', 28, 28, 364, 205, screen(look.radius > 8 ? 8 : 0)),
      comp(look, 'title', 'Título da música', 32, 244, 356, 52, { text: { ...titleT, size: 21 } }),
      comp(look, 'requester', 'Solicitante', 32, 300, 246, 20, { text: { ...dim, size: 14 } }),
      comp(look, 'time', 'Tempo', 278, 300, 110, 20, { text: right, props: { timeMode: 'both' } }),
      comp(look, 'progress', 'Barra de progresso', 32, 330, 356, 4, line),
      ...next(32, 352, 356, 146, 5),
      comp(look, 'notifications', 'Notificações', 16, 516, 388, 72, toast),
    ] };
  }
  if (presentation === 'footer') {
    // sits at the bottom of a 1280-wide scene, so notices go above the bar
    return { ...base, presentation, canvas: { width: 1280, height: 336 }, components: [
      comp(look, 'notifications', 'Notificações', 24, 0, 1232, 112, toast),
      comp(look, 'panel', 'Fundo da faixa', 0, 112, 1280, 224, { box: { ...straight.box, radius: 0 } }),
      comp(look, 'video', 'Player de vídeo', 24, 124, 356, 200, screen(look.skew ? 0 : 8)),
      comp(look, 'status', 'Indicador de reprodução', 412, 134, 480, 18, { text: label }),
      comp(look, 'title', 'Título da música', 412, 156, 480, 40, { text: { ...titleT, size: 30, maxLines: 1 } }),
      comp(look, 'artist', 'Artista', 412, 198, 480, 24, { text: { ...dim, size: 18 } }),
      comp(look, 'avatar', 'Avatar de quem pediu', 412, 236, 36, 36, round),
      comp(look, 'requester', 'Solicitante', 458, 243, 434, 22, { text: { ...dim, size: 16 } }),
      comp(look, 'progress', 'Barra de progresso', 412, 288, 480, 5, line),
      comp(look, 'time', 'Tempo', 412, 300, 480, 18, { text: { ...dim, size: 13 }, props: { timeMode: 'both' } }),
      comp(look, 'panel', 'Divisória', 924, 134, 2, 180, { box: { fill: { kind: 'solid', colors: ['$surface'], angle: 0, stripes: false } } }),
      ...next(956, 134, 300, 180, 5),
    ] };
  }
  if (presentation === 'full') {
    // legacy layout: #app at 24,24, 760px wide; top 3 above the card, lyrics/toasts below.
    // No command bar: viewers don't read it. It can still be added in the editor
    return { ...base, presentation, canvas: { width: 820, height: 480 }, components: [
      comp(look, 'ranking', 'Ranking Top 3', 24, 24, 760, 38, { box: strip(look), text: { size: 16 }, props: { count: 3 } }),
      comp(look, 'panel', 'Fundo do card', 24, 68, 760, 226, { box: panelBox }),
      comp(look, 'video', 'Player de vídeo', 38, 81, 356, 200, { box: { radius: look.skew ? 0 : 8, skew: look.skew ? -4.5 : 0, fill: { kind: 'solid', colors: ['$surface'], angle: 0, stripes: false } } }),
      comp(look, 'status', 'Indicador de reprodução', 412, 112, 356, 18, { text: label }),
      comp(look, 'title', 'Título da música', 412, 134, 356, 66, { text: titleT }),
      comp(look, 'requester', 'Solicitante', 412, 204, 356, 22, { text: dim }),
      comp(look, 'progress', 'Barra de progresso', 412, 240, 352, 4, bar),
      comp(look, 'time', 'Tempo', 412, 250, 180, 18, { text: { ...dim, size: 13 }, props: { timeMode: 'both' } }),
      comp(look, 'votes', 'Votos para pular', 592, 250, 172, 18, { text: { size: 13, color: '$accent2', align: 'right' } }),
      comp(look, 'image', 'Avatar esquerdo', 2, 202, 96, 96, { props: { assetId: null }, showWhen: 'playing' }),
      comp(look, 'image', 'Avatar direito', 728, 202, 96, 96, { props: { assetId: null }, showWhen: 'playing' }),
      comp(look, 'lyrics', 'Letra sincronizada', 24, 300, 760, 62, { box: strip(look), text: { size: 22, weight: 700, align: 'center' }, props: { showNext: true }, showWhen: 'playing' }),
      comp(look, 'notifications', 'Notificações', 24, 368, 760, 100, { text: { size: 15, weight: 600, color: '$bg' } }),
    ] };
  }
  if (presentation === 'compact') {
    // the legacy compact mode hid the player off-screen; here the player stays visible at the 200x200 minimum
    return { ...base, presentation, canvas: { width: 640, height: 330 }, components: [
      comp(look, 'panel', 'Fundo do card', 16, 16, 600, 224, { box: panelBox }),
      comp(look, 'video', 'Player de vídeo', 28, 28, 200, 200, { box: { radius: look.skew ? 0 : 8, fill: { kind: 'solid', colors: ['$surface'], angle: 0, stripes: false } } }),
      comp(look, 'status', 'Indicador de reprodução', 248, 64, 350, 18, { text: label }),
      comp(look, 'title', 'Título da música', 248, 86, 350, 56, { text: { ...titleT, size: 20 } }),
      comp(look, 'requester', 'Solicitante', 248, 146, 350, 22, { text: dim }),
      comp(look, 'progress', 'Barra de progresso', 248, 186, 340, 4, bar),
      comp(look, 'time', 'Tempo', 248, 196, 200, 18, { text: { ...dim, size: 13 }, props: { timeMode: 'both' } }),
      comp(look, 'queueCount', 'Músicas na fila', 448, 196, 140, 18, { text: { size: 13, color: '$accent2', align: 'right' } }),
      comp(look, 'notifications', 'Notificações', 16, 246, 600, 80, { text: { size: 14, weight: 600, color: '$bg' } }),
    ] };
  }
  return { ...base, presentation, canvas: { width: 560, height: 240 }, components: [
    comp(look, 'video', 'Player de vídeo', 0, 20, 200, 200, { box: { radius: look.skew ? 0 : 10 } }),
    comp(look, 'title', 'Título da música', 216, 92, 340, 32, { text: { ...titleT, size: 22, maxLines: 1, shadow: true } }),
    comp(look, 'requester', 'Solicitante', 216, 126, 340, 22, { text: { ...dim, shadow: true } }),
    comp(look, 'progress', 'Barra de progresso', 216, 156, 300, 3, bar),
  ] };
}

// newly added parts start from this template (editor "add component")
export function newComponent(themeId: ThemeId, type: ComponentType, name: string, id: string): WidgetComponent {
  const look: Look = THEMES[themeId] ?? THEMES.classic;
  const size: Partial<Record<ComponentType, [number, number]>> = { video: [356, 200], panel: [300, 120], image: [96, 96], avatar: [48, 48], progress: [300, 4], ranking: [400, 38], upNext: [320, 90], lyrics: [500, 60], notifications: [400, 90] };
  const [w, h] = size[type] ?? [260, 28];
  const c = comp(look, type, name, 40, 40, w, h, {
    props: type === 'image' ? { assetId: null } : type === 'text' ? { content: 'Seu texto' } : type === 'upNext' || type === 'ranking' ? { count: 3 } : type === 'progress' ? { barColor: '$accent' } : {},
    box: type === 'panel' ? strip(look) : {},
  });
  return { ...c, id };
}
