import React from 'react'

export const OrbitalLogo: React.FC<{ size?: number }> = ({ size = 30 }) => (
  <svg width={size} height={size} viewBox="0 0 36 36" fill="none" aria-label="ORBITAL Logo">
    <circle cx="18" cy="18" r="8" stroke="#59D5FF" strokeWidth="1.6" />
    <circle cx="18" cy="18" r="3.2" fill="#59D5FF" fillOpacity="0.25" stroke="#59D5FF" strokeWidth="1.2" />
    <ellipse
      cx="18"
      cy="18"
      rx="15.5"
      ry="6.5"
      transform="rotate(-28 18 18)"
      stroke="#8C7CFF"
      strokeWidth="1.4"
      strokeDasharray="3 2"
    />
    <circle cx="29.5" cy="11.5" r="2.2" fill="#4BE3A1" />
  </svg>
)
