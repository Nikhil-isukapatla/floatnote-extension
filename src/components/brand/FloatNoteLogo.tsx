import React from 'react';

interface FloatNoteLogoProps {
  size?: number;
  className?: string;
}

export const FloatNoteLogo: React.FC<FloatNoteLogoProps> = ({ size = 24, className = '' }) => {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 48 48"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      <rect x="3" y="3" width="42" height="42" rx="12" fill="#18181B" />
      <rect
        x="3.5"
        y="3.5"
        width="41"
        height="41"
        rx="11.5"
        stroke="#EAB308"
        strokeOpacity="0.35"
      />
      <path
        d="M14 13C14 11.3431 15.3431 10 17 10H29L36 17V34C36 35.6569 34.6569 37 33 37H17C15.3431 37 14 35.6569 14 34V13Z"
        fill="#FFFEFA"
      />
      <path d="M29 10L36 17H31C29.8954 17 29 16.1046 29 15V10Z" fill="#EAB308" />
      <rect x="18" y="15.5" width="8" height="2.4" rx="1.2" fill="#EAB308" />
      <rect x="18" y="22" width="13" height="2" rx="1" fill="#3F3F46" />
      <rect x="18" y="27" width="9.5" height="2" rx="1" fill="#71717A" />
      <circle cx="30.5" cy="31.5" r="2.6" fill="#EAB308" />
    </svg>
  );
};
