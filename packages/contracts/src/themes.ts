import type { ComponentType, WidgetComponent, WidgetDesign } from './design.ts';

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
};

// Colours and shapes copied from the legacy CSS (legacy/*.html)
export const THEMES = {
  classic: {
    name: 'Clássico', description: 'Preto e grafite com destaques dourados e cantos arredondados.',
    palette: { accent: '#FFBF00', accent2: '#E5A000', text: '#F5F5F5', dim: '#A8A8A8', bg: '#121212', surface: '#1E1E1E' },
    font: 'Inter', italic: false, skew: 0, radius: 14, stripes: false, panelColors: ['$bg'], border: '$surface', barGlow: false,
  },
  dragao: {
    name: 'Dragão', description: 'Preto e vermelho, formas inclinadas e linhas de velocidade.',
    palette: { accent: '#FF6675', accent2: '#B80F27', text: '#FF6675', dim: '#E05A68', bg: '#0B0708', surface: '#260A0F' },
    font: 'Barlow Semi Condensed', italic: true, skew: -9, radius: 4, stripes: true, panelColors: ['#0B0708', '#17070B', '#3C0913'], border: '#E018308C', barGlow: true,
  },
  reborn: {
    name: 'Reborn', description: 'Azul-escuro e branco, esportivo e moderno.',
    palette: { accent: '#FFFFFF', accent2: '#6EC1FF', text: '#FFFFFF', dim: '#B0C4E8', bg: '#0A1838', surface: '#16295C' },
    font: 'Barlow Semi Condensed', italic: true, skew: -9, radius: 4, stripes: true, panelColors: ['#0A1838', '#0E2250', '#133377'], border: '#6EC1FF38', barGlow: true,
  },
} satisfies Record<string, Look>;
export type ThemeId = keyof typeof THEMES;
export const THEME_IDS = Object.keys(THEMES) as ThemeId[];
export const PRESENTATIONS = { full: 'Completo', compact: 'Compacto', minimal: 'Minimalista' } as const;
export type Presentation = keyof typeof PRESENTATIONS;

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
    },
    props: over.props ?? {},
  };
}

function strip(look: Look): Partial<WidgetComponent['box']> {
  const fill = look.stripes
    ? { kind: 'linear' as const, colors: look.panelColors as WidgetComponent['box']['fill']['colors'], angle: 100, stripes: true }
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

  if (presentation === 'full') {
    // legacy layout: #app at 24,24, 760px wide; top 3 above the card, lyrics/commands/toasts below
    return { ...base, presentation, canvas: { width: 820, height: 520 }, components: [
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
      comp(look, 'commands', 'Comandos do chat', 24, 368, 760, 36, { box: strip(look), text: { ...dim, size: 16, align: 'center' } }),
      comp(look, 'notifications', 'Notificações', 24, 410, 760, 100, { text: { size: 15, weight: 600, color: '$bg' } }),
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
      comp(look, 'commands', 'Comandos do chat', 16, 246, 600, 34, { box: strip(look), text: { ...dim, size: 15, align: 'center' }, showWhen: 'idle' }),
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
  const size: Partial<Record<ComponentType, [number, number]>> = { video: [356, 200], panel: [300, 120], image: [96, 96], progress: [300, 4], ranking: [400, 38], upNext: [320, 90], lyrics: [500, 60], notifications: [400, 90] };
  const [w, h] = size[type] ?? [260, 28];
  const c = comp(look, type, name, 40, 40, w, h, {
    props: type === 'image' ? { assetId: null } : type === 'text' ? { content: 'Seu texto' } : type === 'upNext' || type === 'ranking' ? { count: 3 } : type === 'progress' ? { barColor: '$accent' } : {},
    box: type === 'panel' ? strip(look) : {},
  });
  return { ...c, id };
}
