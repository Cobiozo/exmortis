import { useState, useEffect } from "react";

const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL;

export const useClientIp = () => {
  const [clientIp, setClientIp] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchIp = async () => {
      try {
        const response = await fetch(`${SUPABASE_URL}/functions/v1/get-client-ip`);
        if (response.ok) {
          const data = await response.json();
          setClientIp(data.ip || "unknown");
        }
      } catch (error) {
        console.error("Error fetching client IP:", error);
        setClientIp("unknown");
      } finally {
        setLoading(false);
      }
    };

    fetchIp();
  }, []);

  return { clientIp, loading };
};
