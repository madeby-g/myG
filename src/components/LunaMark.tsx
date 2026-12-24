interface LunaMarkProps {
  className?: string;
}

export function LunaMark({ className = 'w-8 h-8' }: LunaMarkProps) {
  return (
    <svg
      viewBox="0 0 36 36"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={`text-[#0066FF] dark:text-[#2E8BFF] shrink-0 ${className}`}
      role="img"
      aria-label="madebyG logo"
    >
      <text
        x="50%"
        y="53%"
        dominantBaseline="central"
        textAnchor="middle"
        fill="currentColor"
        fontFamily="'Helvetica Neue', Helvetica, Arial, sans-serif"
        fontWeight="100"
        fontSize="31"
      >
        G
      </text>
    </svg>
  );
}
