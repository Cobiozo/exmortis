import { useState, useEffect } from "react";
import { useTranslation } from "react-i18next";

interface CountdownTimerProps {
  targetDate: string;
  prefix?: string;
  className?: string;
}

export const CountdownTimer = ({ targetDate, prefix, className }: CountdownTimerProps) => {
  const { t } = useTranslation();
  const [timeLeft, setTimeLeft] = useState({ days: 0, hours: 0, minutes: 0, seconds: 0 });

  useEffect(() => {
    const calculateTimeLeft = () => {
      const now = new Date().getTime();
      const target = new Date(targetDate).getTime();
      const diff = target - now;

      if (diff > 0) {
        const newTimeLeft = {
          days: Math.floor(diff / (1000 * 60 * 60 * 24)),
          hours: Math.floor((diff % (1000 * 60 * 60 * 24)) / (1000 * 60 * 60)),
          minutes: Math.floor((diff % (1000 * 60 * 60)) / (1000 * 60)),
          seconds: Math.floor((diff % (1000 * 60)) / 1000)
        };
        // Only update state if values changed to prevent unnecessary re-renders
        setTimeLeft(prev => {
          if (prev.days !== newTimeLeft.days || 
              prev.hours !== newTimeLeft.hours || 
              prev.minutes !== newTimeLeft.minutes || 
              prev.seconds !== newTimeLeft.seconds) {
            return newTimeLeft;
          }
          return prev;
        });
      } else {
        setTimeLeft(prev => {
          if (prev.days !== 0 || prev.hours !== 0 || prev.minutes !== 0 || prev.seconds !== 0) {
            return { days: 0, hours: 0, minutes: 0, seconds: 0 };
          }
          return prev;
        });
      }
    };

    calculateTimeLeft();
    
    // Fixed 1s interval for smooth countdown
    const interval = setInterval(calculateTimeLeft, 1000);
    return () => clearInterval(interval);
  }, [targetDate]);

  if (timeLeft.days === 0 && timeLeft.hours === 0 && timeLeft.minutes === 0 && timeLeft.seconds === 0) {
    return null;
  }

  return (
    <div className={className || "flex items-center gap-1 text-xs text-primary font-medium"}>
      <span>{prefix || t('webinars.startsIn')}:</span>
      {timeLeft.days > 0 && <span>{timeLeft.days}{t('webinars.days').charAt(0)}</span>}
      <span>{timeLeft.hours}{t('webinars.hours').charAt(0)}</span>
      <span>{timeLeft.minutes}{t('webinars.minutes').charAt(0)}</span>
      <span>{timeLeft.seconds}{t('webinars.seconds').charAt(0)}</span>
    </div>
  );
};
