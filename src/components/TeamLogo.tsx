'use client';

interface TeamLogoProps {
  shortName: string;
  primaryColor?: string;
  size?: 'xs' | 'sm' | 'md' | 'lg';
}

export function TeamLogo({ shortName, primaryColor = '#F59E0B', size = 'md' }: TeamLogoProps) {
  const sizes = {
    xs: 'h-6 w-6 text-[9px] rounded-md',
    sm: 'h-8 w-8 text-[10px] rounded-lg',
    md: 'h-10 w-10 text-xs rounded-xl',
    lg: 'h-14 w-14 text-sm rounded-2xl',
  };

  return (
    <div
      className={`flex shrink-0 items-center justify-center border font-[family-name:var(--font-space)] font-extrabold tracking-tight shadow-inner ${sizes[size]}`}
      style={{
        backgroundColor: `${primaryColor}22`,
        borderColor: `${primaryColor}66`,
        color: primaryColor,
      }}
    >
      {shortName.slice(0, 4)}
    </div>
  );
}
