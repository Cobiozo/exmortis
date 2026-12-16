import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';

export type LobbyKind = 'meeting' | 'webinar';

export type BlockAlign = 'left' | 'center' | 'right';
export type FontWeight = 'normal' | 'medium' | 'semibold' | 'bold';
export type ShadowSize = 'none' | 'sm' | 'md' | 'lg';
export type BlockAnimation = 'none' | 'fade' | 'pulse' | 'slide-up';

export interface BlockStyle {
  align?: BlockAlign;
  color?: string;
  bgColor?: string;
  padding?: number;
  radius?: number;
  maxWidth?: number;
  marginTop?: number;
  marginBottom?: number;
  fontWeight?: FontWeight;
  italic?: boolean;
  shadow?: ShadowSize;
  animation?: BlockAnimation;
  hidden?: boolean;
}

export type LobbyBlock = BlockStyle & (
  | { id: string; type: 'heading'; text: string; size?: 'sm' | 'md' | 'lg' | 'xl' }
  | { id: string; type: 'text'; text: string }
  | { id: string; type: 'html'; html: string }
  | { id: string; type: 'image'; url: string; alt?: string; width?: string; fit?: 'cover' | 'contain'; href?: string }
  | { id: string; type: 'video'; url: string; autoplay?: boolean; muted?: boolean; loop?: boolean }
  | { id: string; type: 'countdown'; label?: string; size?: 'sm' | 'md' | 'lg' | 'xl'; format?: 'hms' | 'ms' | 'words' }
  | {
      id: string;
      type: 'host';
      showAvatar?: boolean;
      showName?: boolean;
      avatarSize?: number;
      subtitle?: string;
      /** Custom uploaded image URL (overrides avatar/event thumbnail). */
      imageUrl?: string;
      /** Shape of the host image. */
      imageShape?: 'circle' | 'rounded' | 'square';
      /** object-fit for the image. */
      imageFit?: 'cover' | 'contain';
      /** object-position, e.g. "center" or "50% 20%". */
      imagePosition?: string;
      /** Width in px (falls back to avatarSize for backwards compat). */
      imageWidth?: number;
      /** Height in px (defaults to imageWidth). */
      imageHeight?: number;
      /** Border thickness in px. */
      imageBorderWidth?: number;
      /** Border color. */
      imageBorderColor?: string;
      /** Shadow size. */
      imageShadow?: 'none' | 'sm' | 'md' | 'lg';
      /** Show pulsing ring animation. */
      imagePulse?: boolean;
    }
  | { id: string; type: 'spinner'; label?: string }
  | { id: string; type: 'divider' }
  | { id: string; type: 'spacer'; height?: number }
  | { id: string; type: 'icon'; icon?: string; iconUrl?: string; size?: number }
  | { id: string; type: 'button'; label: string; href: string; variant?: 'primary' | 'outline' | 'ghost' }
  | { id: string; type: 'logo'; url?: string; width?: number }
  | { id: string; type: 'progressBar'; label?: string }
  | { id: string; type: 'list'; items: { text: string; icon?: string }[] }
);

export interface LobbyBackground {
  color?: string;
  imageUrl?: string;
  blur?: number;
  overlayColor?: string;
  overlayOpacity?: number; // 0..100
  gradientFrom?: string;
  gradientTo?: string;
  gradientDirection?: 'to-b' | 'to-t' | 'to-r' | 'to-l' | 'to-br' | 'to-tr';
}

export interface LobbyConfig {
  id: string;
  kind: LobbyKind;
  blocks: LobbyBlock[];
  background: LobbyBackground;
  updated_at: string;
}

export function useLobbyConfig(kind: LobbyKind) {
  return useQuery({
    queryKey: ['lobby-config', kind],
    queryFn: async (): Promise<LobbyConfig | null> => {
      const { data, error } = await supabase
        .from('lobby_configs' as any)
        .select('*')
        .eq('kind', kind)
        .maybeSingle();
      if (error) throw error;
      return data as unknown as LobbyConfig | null;
    },
    staleTime: 60_000,
  });
}

export function useSaveLobbyConfig() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ kind, blocks, background }: { kind: LobbyKind; blocks: LobbyBlock[]; background: LobbyBackground }) => {
      const { error } = await supabase
        .from('lobby_configs' as any)
        .upsert(
          { kind, blocks: blocks as any, background: background as any, updated_at: new Date().toISOString() },
          { onConflict: 'kind' }
        );
      if (error) throw error;
    },
    onSuccess: (_d, vars) => {
      qc.invalidateQueries({ queryKey: ['lobby-config', vars.kind] });
    },
  });
}
