interface SignalBarsProps {
  activeBars: number;
  colorHex: string;
  size?: 'sm' | 'md';
}

export function SignalBars({ activeBars, colorHex, size = 'md' }: SignalBarsProps) {
  const heights = size === 'sm' ? [5, 8, 11, 14] : [6, 10, 14, 18];
  const barWidth = size === 'sm' ? 3 : 3.5;

  return (
    <div
      className="flex items-end gap-[2.5px] shrink-0"
      aria-hidden="true"
    >
      {heights.map((h, i) => {
        const isActive = i < activeBars;
        return (
          <span
            key={i}
            className="rounded-[1px] transition-colors duration-200"
            style={{
              width: `${barWidth}px`,
              height: `${h}px`,
              backgroundColor: isActive ? colorHex : 'rgba(255,255,255,0.12)',
            }}
          />
        );
      })}
    </div>
  );
}

interface PingSparklineProps {
  values: number[];
  colorHex: string;
  height?: number;
}

export function PingSparkline({ values, colorHex, height = 28 }: PingSparklineProps) {
  if (values.length < 2) {
    return (
      <div
        className="w-full flex items-center"
        style={{ height: `${height}px` }}
        aria-hidden="true"
      >
        <div className="w-full h-[1px] bg-white/[0.08]" />
      </div>
    );
  }

  const width = 160;
  const padY = 4;
  const min = Math.min(...values);
  const max = Math.max(...values);
  const range = Math.max(max - min, 10);

  const points = values.map((v, idx) => {
    const x = (idx / (values.length - 1)) * width;
    const y = height - padY - ((v - min) / range) * (height - padY * 2);
    return `${x.toFixed(1)},${y.toFixed(1)}`;
  });

  const linePath = `M ${points.join(' L ')}`;
  const areaPath = `${linePath} L ${width},${height} L 0,${height} Z`;

  return (
    <svg
      viewBox={`0 0 ${width} ${height}`}
      className="w-full overflow-visible"
      style={{ height: `${height}px` }}
      preserveAspectRatio="none"
      aria-hidden="true"
    >
      <path d={areaPath} fill={colorHex} fillOpacity="0.12" />
      <path
        d={linePath}
        fill="none"
        stroke={colorHex}
        strokeWidth="1.75"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}
