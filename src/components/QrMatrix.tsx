import {useMemo} from 'react';

interface QrMatrixProps {
  value: string;
  size?: number;
  className?: string;
  darkColor?: string;
  lightColor?: string;
}

/**
 * Deterministic high-contrast vector QR-style matrix with standard 7x7 finder patterns,
 * timing lines, alignment pattern, and hash-seeded data modules.
 */
export function QrMatrix({
  value,
  size = 200,
  className = '',
  darkColor = '#071022',
  lightColor = '#FFFFFF',
}: QrMatrixProps) {
  const gridSize = 25;

  const modules = useMemo(() => {
    const grid: boolean[][] = Array.from({length: gridSize}, () =>
      Array.from({length: gridSize}, () => false)
    );
    const reserved: boolean[][] = Array.from({length: gridSize}, () =>
      Array.from({length: gridSize}, () => false)
    );

    const drawFinder = (r0: number, c0: number) => {
      for (let r = -1; r <= 7; r++) {
        for (let c = -1; c <= 7; c++) {
          const rr = r0 + r;
          const cc = c0 + c;
          if (rr < 0 || rr >= gridSize || cc < 0 || cc >= gridSize) continue;
          reserved[rr][cc] = true;
          const inOuter = r >= 0 && r <= 6 && c >= 0 && c <= 6;
          if (!inOuter) {
            grid[rr][cc] = false;
            continue;
          }
          const isBorder = r === 0 || r === 6 || c === 0 || c === 6;
          const isCenter = r >= 2 && r <= 4 && c >= 2 && c <= 4;
          grid[rr][cc] = isBorder || isCenter;
        }
      }
    };

    drawFinder(0, 0);
    drawFinder(0, gridSize - 7);
    drawFinder(gridSize - 7, 0);

    // Alignment pattern at (16, 16)
    for (let r = -2; r <= 2; r++) {
      for (let c = -2; c <= 2; c++) {
        const rr = 18 + r;
        const cc = 18 + c;
        reserved[rr][cc] = true;
        const isEdge = Math.abs(r) === 2 || Math.abs(c) === 2;
        const isCenter = r === 0 && c === 0;
        grid[rr][cc] = isEdge || isCenter;
      }
    }

    // Timing patterns
    for (let i = 8; i < gridSize - 8; i++) {
      reserved[6][i] = true;
      reserved[i][6] = true;
      grid[6][i] = i % 2 === 0;
      grid[i][6] = i % 2 === 0;
    }

    // Deterministic FNV-like PRNG seeded from value
    let seed = 2166136261;
    for (let i = 0; i < value.length; i++) {
      seed ^= value.charCodeAt(i);
      seed = Math.imul(seed, 16777619);
    }

    const nextBit = () => {
      seed ^= seed << 13;
      seed ^= seed >>> 17;
      seed ^= seed << 5;
      return (seed >>> 0) % 100 < 52;
    };

    for (let r = 0; r < gridSize; r++) {
      for (let c = 0; c < gridSize; c++) {
        if (!reserved[r][c]) {
          grid[r][c] = nextBit();
        }
      }
    }

    return grid;
  }, [value]);

  const quietZone = 2;
  const viewBoxSize = gridSize + quietZone * 2;

  return (
    <svg
      width={size}
      height={size}
      viewBox={`0 0 ${viewBoxSize} ${viewBoxSize}`}
      role="img"
      aria-label={`رمز QR للرمز ${value}`}
      className={className}
      shapeRendering="crispEdges"
    >
      <rect width={viewBoxSize} height={viewBoxSize} fill={lightColor} rx="0.8" />
      {modules.map((row, r) =>
        row.map((on, c) =>
          on ? (
            <rect
              key={`${r}-${c}`}
              x={c + quietZone}
              y={r + quietZone}
              width={0.96}
              height={0.96}
              fill={darkColor}
            />
          ) : null
        )
      )}
    </svg>
  );
}
