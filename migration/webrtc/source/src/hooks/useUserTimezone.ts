import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';

const DEFAULT_TIMEZONE = 'Europe/Warsaw';

/**
 * Hook to get the user's preferred timezone from their profile.
 * Returns 'Europe/Warsaw' as default if not set or user is not logged in.
 * Results are cached via React Query.
 */
export function useUserTimezone(): string {
  const { data: timezone } = useQuery({
    queryKey: ['user-timezone'],
    queryFn: async () => {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return DEFAULT_TIMEZONE;
      
      const { data: profile } = await supabase
        .from('profiles')
        .select('timezone')
        .eq('user_id', user.id)
        .single();
      
      return profile?.timezone || DEFAULT_TIMEZONE;
    },
    staleTime: 10 * 60 * 1000, // 10 minutes
    gcTime: 30 * 60 * 1000,    // 30 minutes
  });
  
  return timezone || DEFAULT_TIMEZONE;
}
