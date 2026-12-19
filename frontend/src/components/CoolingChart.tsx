import React from "react";

interface CoolingChartProps {
  currentTempC: number;
  targetTempC: number;
  runwayLowMin: number | null;
  runwayHighMin: number | null;
}

export function CoolingChart({
  currentTempC,
  targetTempC,
  runwayLowMin,
  runwayHighMin,
}: CoolingChartProps) {
  const width = 460;
  const height = 160;
  const padX = 28;
  const padY = 20;

  const endMin = Math.max(runwayHighMin || 180, 120);
  const startTemp = currentTempC;
  const minTemp = Math.min(targetTempC - 2, startTemp - 4);
  const maxTemp = Math.max(startTemp + 1, targetTempC + 2);

  const toX = (min: number) => padX + (min / endMin) * (width - padX * 2);
  const toY = (temp: number) =>
    padY + (1 - (temp - minTemp) / Math.max(1, maxTemp - minTemp)) * (height - padY * 2);

  const midMin =
    runwayLowMin != null && runwayHighMin != null ? (runwayLowMin + runwayHighMin) / 2 : endMin * 0.7;

  const yStart = toY(startTemp);
  const yTarget = toY(targetTempC);
  const xLow = toX(runwayLowMin ?? midMin * 0.75);
  const xMid = toX(midMin);
  const xHigh = toX(runwayHighMin ?? midMin * 1.25);

  return (
    <div className="w-full">
      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="w-full h-44"
        role="img"
        aria-label="Estimated indoor cooling trajectory with uncertainty band"
      >
        <line x1={padX} y1={yTarget} x2={width - padX} y2={yTarget} stroke="#F59E0B" strokeDasharray="4 4" strokeWidth="1.5" />
        <text x={width - padX} y={yTarget - 5} textAnchor="end" fontSize="10" fill="#B45309" fontWeight="600">
          Planning threshold ({targetTempC.toFixed(1)} °C)
        </text>

        {/* Uncertainty band */}
        <path
          d={`M ${padX} ${yStart} Q ${(padX + xLow) / 2} ${(yStart + yTarget) / 2 - 8} ${xLow} ${yTarget} L ${xHigh} ${yTarget} Q ${(padX + xHigh) / 2} ${(yStart + yTarget) / 2 + 4} ${padX} ${yStart} Z`}
          fill="#2F6FED"
          fillOpacity="0.14"
        />

        {/* Central cooling curve */}
        <path
          d={`M ${padX} ${yStart} Q ${(padX + xMid) / 2} ${(yStart + yTarget) / 2 - 4} ${xMid} ${yTarget}`}
          fill="none"
          stroke="#2F6FED"
          strokeWidth="2.5"
          strokeLinecap="round"
        />

        <circle cx={padX} cy={yStart} r="4" fill="#2F6FED" />
        <circle cx={xMid} cy={yTarget} r="4" fill="#F59E0B" />

        <text x={padX} y={height - 4} fontSize="10" fill="#64748B">
          Now ({startTemp.toFixed(1)} °C)
        </text>
        <text x={width - padX} y={height - 4} textAnchor="end" fontSize="10" fill="#64748B">
          Time horizon →
        </text>
      </svg>
    </div>
  );
}
