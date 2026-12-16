import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { CountdownTimer } from '@/components/CountdownTimer';
import { Loader2 } from 'lucide-react';
import * as LucideIcons from 'lucide-react';
import type { LobbyBlock, LobbyBackground, BlockStyle } from '@/hooks/useLobbyConfig';
import { RichTextContent } from '@/components/ui/rich-text-content';

interface LobbyRendererProps {
  blocks: LobbyBlock[];
  background?: LobbyBackground;
  context: {
    eventTitle: string;
    scheduledDate?: string;
    hostAvatarUrl?: string | null;
    hostDisplayName?: string | null;
    eventThumbnailUrl?: string | null;
    fallbackLogo?: string;
    speakerName?: string | null;
    meetingDate?: string | null;
    meetingTime?: string | null;
    meetingDescription?: string | null;
    lobbyLink?: string | null;
    meetingRoomLink?: string | null;
    appUrl?: string | null;
    minutesToStart?: string | number | null;
  };
}


const HEADING_SIZES = { sm: 'text-lg', md: 'text-xl', lg: 'text-2xl', xl: 'text-4xl' } as const;
const ALIGN = { left: 'text-left', center: 'text-center', right: 'text-right' } as const;
const FONT_WEIGHT = { normal: 'font-normal', medium: 'font-medium', semibold: 'font-semibold', bold: 'font-bold' } as const;
const SHADOW = { none: '', sm: 'shadow-sm', md: 'shadow-md', lg: 'shadow-lg' } as const;
const ANIM = { none: '', fade: 'animate-in fade-in', pulse: 'animate-pulse', 'slide-up': 'animate-in slide-in-from-bottom-2' } as const;
const JUSTIFY = { left: 'justify-start', center: 'justify-center', right: 'justify-end' } as const;

function sanitizeHtml(html: string): string {
  return (html || '')
    .replace(/<script[\s\S]*?<\/script>/gi, '')
    .replace(/\son\w+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, '')
    .replace(/javascript:/gi, '');
}

function styleFrom(b: BlockStyle): React.CSSProperties {
  return {
    padding: b.padding,
    borderRadius: b.radius,
    marginTop: b.marginTop,
    marginBottom: b.marginBottom,
    maxWidth: b.maxWidth,
    background: b.bgColor,
    color: b.color,
    fontStyle: b.italic ? 'italic' : undefined,
  };
}

function wrapperCls(b: BlockStyle): string {
  return [
    b.fontWeight ? FONT_WEIGHT[b.fontWeight] : '',
    b.shadow && b.shadow !== 'none' ? SHADOW[b.shadow] : '',
    b.animation && b.animation !== 'none' ? ANIM[b.animation] : '',
  ].filter(Boolean).join(' ');
}

function backgroundStyle(bg?: LobbyBackground): React.CSSProperties {
  const s: React.CSSProperties = {};
  if (bg?.gradientFrom && bg?.gradientTo) {
    const dirMap: Record<string, string> = {
      'to-b': 'to bottom', 'to-t': 'to top', 'to-r': 'to right', 'to-l': 'to left',
      'to-br': 'to bottom right', 'to-tr': 'to top right',
    };
    s.backgroundImage = `linear-gradient(${dirMap[bg.gradientDirection || 'to-b']}, ${bg.gradientFrom}, ${bg.gradientTo})`;
  } else if (bg?.color) {
    s.background = bg.color;
  }
  if (bg?.imageUrl) {
    s.backgroundImage = `${s.backgroundImage ? s.backgroundImage + ',' : ''}url(${bg.imageUrl})`;
    s.backgroundSize = 'cover';
    s.backgroundPosition = 'center';
  }
  return s;
}

export const LobbyRenderer = ({ blocks, background, context }: LobbyRendererProps) => {
  const bgStyle = backgroundStyle(background);
  const overlayOpacity = Math.max(0, Math.min(100, background?.overlayOpacity ?? 0)) / 100;

  return (
    <div className="relative flex-1 flex items-center justify-center min-h-[400px] w-full" style={bgStyle}>
      {overlayOpacity > 0 && (
        <div
          className="absolute inset-0 pointer-events-none"
          style={{ background: background?.overlayColor || '#000', opacity: overlayOpacity }}
        />
      )}
      <div
        className={`relative max-w-lg w-full mx-4 space-y-4 bg-card-elevated border border-border rounded-lg p-6 ${background?.blur ? 'backdrop-blur' : ''}`}
        style={background?.blur ? { backdropFilter: `blur(${background.blur}px)` } : undefined}
      >
        {blocks.filter((b) => !b.hidden).map((b) => {
          const outerStyle = styleFrom(b);
          const outerCls = wrapperCls(b);
          switch (b.type) {
            case 'heading': {
              const cls = `${HEADING_SIZES[b.size || 'md']} font-semibold text-heading ${ALIGN[b.align || 'center']} ${outerCls}`;
              return <h2 key={b.id} className={cls} style={outerStyle}>{interpolate(b.text, context)}</h2>;
            }
            case 'text':
              return (
                <div key={b.id} className={`text-sm ${ALIGN[b.align || 'center']} ${outerCls}`} style={{ color: 'hsl(var(--muted-foreground))', ...outerStyle }}><RichTextContent content={sanitizeHtml(interpolate(b.text, context))} className="[&_p]:m-0" /></div>
              );
            case 'html':
              return (
                <div
                  key={b.id}
                  className={`prose prose-sm max-w-none dark:prose-invert ${ALIGN[b.align || 'left']} ${outerCls}`}
                  style={outerStyle}
                  dangerouslySetInnerHTML={{ __html: sanitizeHtml(b.html) }}
                />
              );
            case 'image': {
              const img = (
                <img
                  src={b.url}
                  alt={b.alt || ''}
                  style={{ width: b.width || '100%', maxWidth: '100%', objectFit: b.fit || 'cover', borderRadius: b.radius }}
                  className="rounded-md"
                />
              );
              return (
                <div key={b.id} className={`flex ${JUSTIFY[b.align || 'center']} ${outerCls}`} style={outerStyle}>
                  {b.href ? <a href={b.href} target="_blank" rel="noopener noreferrer">{img}</a> : img}
                </div>
              );
            }
            case 'video':
              return (
                <div key={b.id} className={`aspect-video overflow-hidden bg-black ${outerCls}`} style={{ borderRadius: b.radius ?? 8, ...outerStyle }}>
                  <iframe
                    src={b.url}
                    className="w-full h-full"
                    allow={`autoplay; encrypted-media`}
                    allowFullScreen
                  />
                </div>
              );
            case 'countdown':
              if (!context.scheduledDate) return null;
              return (
                <div key={b.id} className={`${ALIGN[b.align || 'center']} ${outerCls}`} style={outerStyle}>
                  <CountdownTimer
                    targetDate={context.scheduledDate}
                    prefix={b.label || 'Rozpoczęcie za'}
                    className={`inline-flex items-center gap-1.5 font-medium ${b.size === 'lg' ? 'text-lg' : b.size === 'xl' ? 'text-2xl' : b.size === 'sm' ? 'text-xs' : 'text-sm'}`}
                  />
                </div>
              );
            case 'host': {
              const width = b.imageWidth ?? b.avatarSize ?? 80;
              const height = b.imageHeight ?? width;
              const shape = b.imageShape || 'circle';
              const radius = shape === 'circle' ? '9999px' : shape === 'rounded' ? '16px' : '0px';
              const shadowClass = b.imageShadow === 'none'
                ? ''
                : b.imageShadow === 'sm'
                  ? 'shadow-sm'
                  : b.imageShadow === 'lg'
                    ? 'shadow-lg'
                    : 'shadow-md';
              const src = b.imageUrl || context.eventThumbnailUrl || context.hostAvatarUrl || context.fallbackLogo;
              const pulse = b.imagePulse ?? true;
              return (
                <div key={b.id} className={`flex flex-col items-center gap-2 ${outerCls}`} style={outerStyle}>
                  {(b.showAvatar ?? true) && (
                    <div className="relative" style={{ width, height }}>
                      {pulse && (
                        <div
                          className="absolute inset-0 bg-primary/20 animate-ping"
                          style={{ animationDuration: '2s', borderRadius: radius }}
                        />
                      )}
                      <img
                        src={src}
                        alt={context.hostDisplayName || 'Host'}
                        className={`relative ${shadowClass}`}
                        style={{
                          width,
                          height,
                          objectFit: b.imageFit || 'cover',
                          objectPosition: b.imagePosition || 'center',
                          borderRadius: radius,
                          borderWidth: b.imageBorderWidth ?? 2,
                          borderStyle: 'solid',
                          borderColor: b.imageBorderColor || 'hsl(var(--primary) / 0.3)',
                        }}
                      />
                    </div>
                  )}
                  {(b.showName ?? true) && context.hostDisplayName && (
                    <p className="text-sm text-muted-foreground">{context.hostDisplayName}</p>
                  )}
                  {b.subtitle && <p className="text-xs text-muted-foreground">{b.subtitle}</p>}
                </div>
              );
            }
            case 'spinner':
              return (
                <div key={b.id} className={`flex items-center ${JUSTIFY[b.align || 'center']} gap-2 text-sm text-muted-foreground ${outerCls}`} style={outerStyle}>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  {b.label || 'Dołączysz automatycznie po rozpoczęciu'}
                </div>
              );
            case 'divider':
              return <hr key={b.id} className={`border-border ${outerCls}`} style={outerStyle} />;
            case 'spacer':
              return <div key={b.id} style={{ height: b.height ?? 12 }} />;
            case 'icon': {
              const size = b.size || 32;
              const iconIsUrl = !!b.icon && (b.icon.startsWith('http') || b.icon.startsWith('/') || b.icon.startsWith('data:'));
              const urlSrc = b.iconUrl || (iconIsUrl ? b.icon : '');
              if (urlSrc) {
                return (
                  <div key={b.id} className={`flex ${JUSTIFY[b.align || 'center']} ${outerCls}`} style={outerStyle}>
                    <img src={urlSrc} alt="" style={{ width: size, height: size, objectFit: 'contain' }} />
                  </div>
                );
              }
              const IconCmp = (b.icon && (LucideIcons as any)[b.icon]) as React.ComponentType<any> | undefined;
              if (!IconCmp) return null;
              return (
                <div key={b.id} className={`flex ${JUSTIFY[b.align || 'center']} ${outerCls}`} style={outerStyle}>
                  <IconCmp style={{ width: size, height: size, color: b.color || 'hsl(var(--primary))' }} />
                </div>
              );
            }
            case 'button': {
              const variantCls = b.variant === 'outline'
                ? 'border border-primary text-primary'
                : b.variant === 'ghost'
                  ? 'text-primary hover:bg-primary/10'
                  : 'bg-primary text-primary-foreground hover:bg-primary/90';
              return (
                <div key={b.id} className={`flex ${JUSTIFY[b.align || 'center']} ${outerCls}`} style={outerStyle}>
                  <a
                    href={b.href}
                    target="_blank"
                    rel="noopener noreferrer"
                    className={`inline-flex items-center px-4 py-2 rounded-md text-sm font-medium transition ${variantCls}`}
                    style={{ background: b.bgColor, color: b.color, borderRadius: b.radius }}
                  >
                    {b.label}
                  </a>
                </div>
              );
            }
            case 'logo': {
              const url = b.url || context.fallbackLogo || '/icons/icon.svg';
              return (
                <div key={b.id} className={`flex ${JUSTIFY[b.align || 'center']} ${outerCls}`} style={outerStyle}>
                  <img src={url} alt="Logo" style={{ width: b.width || 120, height: 'auto' }} />
                </div>
              );
            }
            case 'progressBar': {
              if (!context.scheduledDate) return null;
              const target = new Date(context.scheduledDate).getTime();
              const now = Date.now();
              const total = target - (target - 15 * 60 * 1000); // last 15 min
              const remaining = Math.max(0, target - now);
              const pct = Math.max(0, Math.min(100, ((total - remaining) / total) * 100));
              return (
                <div key={b.id} className={outerCls} style={outerStyle}>
                  {b.label && <div className="text-xs text-muted-foreground mb-1 text-center">{b.label}</div>}
                  <div className="h-2 rounded-full bg-muted overflow-hidden">
                    <div className="h-full bg-primary transition-all" style={{ width: `${pct}%` }} />
                  </div>
                </div>
              );
            }
            case 'list':
              return (
                <ul key={b.id} className={`space-y-1 text-sm ${outerCls}`} style={outerStyle}>
                  {b.items?.map((it, i) => {
                    const IconCmp = (it.icon && (LucideIcons as any)[it.icon]) as React.ComponentType<any> | undefined;
                    return (
                      <li key={i} className="flex items-center gap-2">
                        {IconCmp ? <IconCmp className="w-4 h-4 text-primary shrink-0" /> : <span className="w-1.5 h-1.5 rounded-full bg-primary shrink-0" />}
                        <span>{interpolate(it.text, context)}</span>
                      </li>
                    );
                  })}
                </ul>
              );
            default:
              return null;
          }
        })}
      </div>
    </div>
  );
};

function interpolate(text: string, ctx: LobbyRendererProps['context']): string {
  return (text || '')
    .replaceAll('{{title}}', ctx.eventTitle || '')
    .replaceAll('{{host}}', ctx.hostDisplayName || '')
    .replaceAll('{{speaker_name}}', ctx.speakerName || ctx.hostDisplayName || '')
    .replaceAll('{{meeting_date}}', ctx.meetingDate || '')
    .replaceAll('{{meeting_time}}', ctx.meetingTime || '')
    .replaceAll('{{meeting_description}}', ctx.meetingDescription || '')
    .replaceAll('{{lobby_link}}', ctx.lobbyLink || '')
    .replaceAll('{{meeting_room_link}}', ctx.meetingRoomLink || '')
    .replaceAll('{{app_url}}', ctx.appUrl || '')
    .replaceAll('{{minutes}}', ctx.minutesToStart != null ? String(ctx.minutesToStart) : '');
}

