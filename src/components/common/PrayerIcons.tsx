import React from 'react';
import type { PrayerId } from '../../lib/prayerEngine';

interface IconProps {
  className?: string;
}

/**
 * Original architectural Mihrab arch & crescent mark for Rouh (رووح).
 */
export const RouhEmblem: React.FC<IconProps> = ({ className = 'h-7 w-7' }) => (
  <svg
    viewBox="0 0 40 40"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    className={className}
    aria-hidden="true"
  >
    <path
      d="M8 34V20C8 12.2 13.4 6.5 20 4.5C26.6 6.5 32 12.2 32 20V34"
      stroke="currentColor"
      strokeWidth="2.2"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
    <path
      d="M12.5 34V21C12.5 15.6 15.8 11.4 20 9.8C24.2 11.4 27.5 15.6 27.5 21V34"
      stroke="currentColor"
      strokeOpacity="0.45"
      strokeWidth="1.5"
      strokeLinecap="round"
    />
    <path
      d="M22.4 17.6C21.6 17.9 20.7 18 19.8 17.8C17.8 17.4 16.5 15.5 16.9 13.5C17.1 12.6 17.6 11.8 18.3 11.3C16.2 11.5 14.5 13.1 14.1 15.3C13.6 17.9 15.3 20.4 17.9 20.9C20.1 21.3 22.2 20.1 23.1 18.2C22.9 17.9 22.7 17.7 22.4 17.6Z"
      fill="currentColor"
    />
    <line
      x1="5.5"
      y1="34"
      x2="34.5"
      y2="34"
      stroke="currentColor"
      strokeWidth="2.2"
      strokeLinecap="round"
    />
  </svg>
);

/**
 * Distinct semantic time-of-day icon for each prayer time.
 */
export const PrayerTimeIcon: React.FC<{ prayerId: PrayerId; className?: string }> = ({
  prayerId,
  className = 'h-5 w-5',
}) => {
  switch (prayerId) {
    case 'fajr':
      return (
        <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
          <path d="M3 17H21" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" />
          <path d="M6 20H18" stroke="currentColor" strokeOpacity="0.55" strokeWidth="1.7" strokeLinecap="round" />
          <path
            d="M15.5 10.2C14.1 10.6 12.6 10.1 11.8 8.8C11 7.5 11.2 5.9 12.2 4.8C9.9 5.1 8.2 7.1 8.3 9.5C8.4 12 10.5 13.9 13 13.8C14.6 13.7 16 12.8 16.7 11.4C16.3 10.8 15.9 10.4 15.5 10.2Z"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinejoin="round"
          />
        </svg>
      );
    case 'sunrise':
      return (
        <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
          <path d="M3 18H21" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" />
          <path
            d="M7 18C7 15.2 9.2 13 12 13C14.8 13 17 15.2 17 18"
            stroke="currentColor"
            strokeWidth="1.9"
            strokeLinecap="round"
          />
          <path d="M12 6V9.5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
          <path d="M9.5 8L12 5.5L14.5 8" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M5.6 12.2L7.2 13.8" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" />
          <path d="M18.4 12.2L16.8 13.8" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" />
        </svg>
      );
    case 'dhuhr':
      return (
        <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
          <circle cx="12" cy="12" r="4.3" stroke="currentColor" strokeWidth="1.9" />
          <path
            d="M12 3V5.2M12 18.8V21M3 12H5.2M18.8 12H21M5.6 5.6L7.2 7.2M16.8 16.8L18.4 18.4M18.4 5.6L16.8 7.2M7.2 16.8L5.6 18.4"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinecap="round"
          />
        </svg>
      );
    case 'asr':
      return (
        <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
          <circle cx="10.5" cy="11" r="3.8" stroke="currentColor" strokeWidth="1.9" />
          <path
            d="M10.5 4.2V5.8M4 11H5.5M5.9 6.4L7 7.5M15.1 6.4L14 7.5"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinecap="round"
          />
          <path
            d="M8 18.5H19.5C19.5 16.3 17.8 14.6 15.6 14.6C14 14.6 12.7 15.5 12.1 16.8"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinecap="round"
          />
        </svg>
      );
    case 'maghrib':
      return (
        <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
          <path d="M3 17H21" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" />
          <path d="M6.5 20H17.5" stroke="currentColor" strokeOpacity="0.55" strokeWidth="1.7" strokeLinecap="round" />
          <path
            d="M7.2 17C7.2 14.3 9.3 12.2 12 12.2C14.7 12.2 16.8 14.3 16.8 17"
            stroke="currentColor"
            strokeWidth="1.9"
            strokeLinecap="round"
          />
          <path d="M12 5.5V9.2" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
          <path d="M9.7 7.4L12 9.7L14.3 7.4" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      );
    case 'isha':
      return (
        <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
          <path
            d="M18.5 14.4C17.3 14.9 15.9 15 14.5 14.7C11.4 14 9.4 10.9 10.1 7.8C10.4 6.5 11.1 5.3 12.1 4.5C8.7 4.8 5.9 7.3 5.2 10.8C4.4 14.9 7.1 18.8 11.2 19.6C14.7 20.3 18.1 18.3 19.4 15.2C19.1 14.8 18.8 14.6 18.5 14.4Z"
            stroke="currentColor"
            strokeWidth="1.9"
            strokeLinejoin="round"
          />
          <circle cx="17.5" cy="7.5" r="1.1" fill="currentColor" />
        </svg>
      );
  }
};

/**
 * Subtle architectural skyline silhouette rendered inside emerald hero headers.
 */
export const MosqueHorizonBackdrop: React.FC<{ className?: string }> = ({
  className = 'pointer-events-none absolute inset-x-0 bottom-0 h-20 w-full',
}) => (
  <svg
    viewBox="0 0 430 90"
    preserveAspectRatio="none"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    className={className}
    aria-hidden="true"
  >
    <path
      d="M0 90V68H28V44L34 32L40 44V68H64C68 50 84 38 104 38C124 38 140 50 144 68H172V34L179 20L186 34V68H210C216 42 238 26 265 26C292 26 314 42 320 68H348V38L355 25L362 38V68H392C398 55 412 48 430 48V90H0Z"
      fill="currentColor"
    />
  </svg>
);
