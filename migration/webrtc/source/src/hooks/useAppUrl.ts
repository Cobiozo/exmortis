import { useEffect, useState } from 'react';
import { supabase } from '@/integrations/supabase/client';

/**
 * Hook to fetch APP_URL from app_settings database table.
 * Provides consistent base URL across the application for link generation.
 * Falls back to window.location.origin if APP_URL is not set.
 */
export function useAppUrl() {
  const [appUrl, setAppUrl] = useState<string>(window.location.origin);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchAppUrl = async () => {
      try {
        const { data, error } = await supabase
          .from('app_settings')
          .select('setting_value')
          .eq('setting_key', 'APP_URL')
          .maybeSingle();
        
        if (error) {
          console.error('Error fetching APP_URL:', error);
          return;
        }
        
        if (data?.setting_value) {
          // Remove trailing slash if present to avoid double slashes
          setAppUrl(data.setting_value.replace(/\/$/, ''));
        }
      } catch (error) {
        console.error('Error fetching APP_URL:', error);
      } finally {
        setLoading(false);
      }
    };

    fetchAppUrl();
  }, []);

  return { appUrl, loading };
}

/**
 * Utility function to fetch APP_URL directly (for use in async handlers).
 * Use this when you need APP_URL inside event handlers or async functions
 * where hooks cannot be called.
 */
export async function getAppUrl(): Promise<string> {
  try {
    const { data, error } = await supabase
      .from('app_settings')
      .select('setting_value')
      .eq('setting_key', 'APP_URL')
      .maybeSingle();
    
    if (error) {
      console.error('Error fetching APP_URL:', error);
      return window.location.origin;
    }
    
    if (data?.setting_value) {
      return data.setting_value.replace(/\/$/, '');
    }
  } catch (error) {
    console.error('Error fetching APP_URL:', error);
  }
  
  return window.location.origin;
}
