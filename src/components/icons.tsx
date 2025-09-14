
import type { SVGProps } from "react";

export function AppLogo(props: SVGProps<SVGSVGElement>) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 100 100"
      {...props}
    >
      <defs>
        <linearGradient id="blueGradient" x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" style={{ stopColor: '#00529b', stopOpacity: 1 }} />
          <stop offset="100%" style={{ stopColor: '#002a4f', stopOpacity: 1 }} />
        </linearGradient>
        <linearGradient id="greenGradient" x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" style={{ stopColor: '#84c441', stopOpacity: 1 }} />
          <stop offset="100%" style={{ stopColor: '#4d8e31', stopOpacity: 1 }} />
        </linearGradient>
      </defs>
      <circle cx="50" cy="50" r="48" fill="white" stroke="url(#blueGradient)" strokeWidth="4" />
      <path 
        d="M50 15 C35 15 25 25 25 40 C25 60 50 85 50 85 C50 85 75 60 75 40 C75 25 65 15 50 15 Z"
        fill="url(#blueGradient)"
      />
      <path 
        d="M50 82 C45 77 45 77 45 77 C50 82 55 77 55 77"
        fill="white"
        stroke="white"
        strokeWidth="1"
      />
      <text 
        x="50" 
        y="53" 
        fontFamily="Arial, sans-serif"
        fontWeight="bold"
        fontSize="38" 
        fill="url(#greenGradient)"
        textAnchor="middle" 
        dominantBaseline="middle"
        stroke="white"
        strokeWidth="1.5"
        strokeLinejoin="round"
      >
        S
      </text>
      <text 
        x="50" 
        y="58" 
        fontFamily="Arial, sans-serif"
        fontWeight="bold"
        fontSize="14" 
        fill="#f5a623"
        textAnchor="middle" 
        dominantBaseline="middle"
      >
        S
      </text>
    </svg>
  );
}
