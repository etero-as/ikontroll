'use client';

import { useState } from 'react';
import type { AnnotationShape } from '@/types/course';

interface Props {
  src: string;
  alt: string;
  annotations?: AnnotationShape[];
  className?: string;
}

interface MeasuredImage {
  src: string;
  w: number;
  h: number;
}

function arrowheadPoints(
  x1: number, y1: number, x2: number, y2: number, headLen: number,
): string {
  const angle = Math.atan2(y2 - y1, x2 - x1);
  const p1x = x2 - headLen * Math.cos(angle - Math.PI / 6);
  const p1y = y2 - headLen * Math.sin(angle - Math.PI / 6);
  const p2x = x2 - headLen * Math.cos(angle + Math.PI / 6);
  const p2y = y2 - headLen * Math.sin(angle + Math.PI / 6);
  return `${x2},${y2} ${p1x},${p1y} ${p2x},${p2y}`;
}

/** Fabric paths are stored in normalized 0–1 image space. Scale each coordinate into pixels. */
function scalePath(path: string, w: number, h: number): string {
  return path.replace(/(-?\d+\.?\d*)/g, (num, _group, offset: number, source: string) => {
    const count = (source.slice(0, offset).match(/\d+\.?\d*/g) || []).length;
    const value = parseFloat(num);
    return String(count % 2 === 0 ? value * w : value * h);
  });
}

/**
 * Displays an image with an optional annotation overlay.
 * The image keeps its own aspect ratio (same as object-contain). The overlay
 * uses the image's pixel size as its viewBox so shapes stay aligned with it
 * instead of stretching to the card.
 */
export default function AnnotatedImage({ src, alt, annotations, className }: Props) {
  const [measured, setMeasured] = useState<MeasuredImage | null>(null);
  const size = measured?.src === src ? measured : null;
  const hasAnnotations = Boolean(annotations && annotations.length > 0 && size);

  return (
    <div
      className={`relative overflow-hidden ${className ?? ''}`}
      role="img"
      aria-label={alt}
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={src}
        alt=""
        aria-hidden
        draggable={false}
        className="absolute inset-0 h-full w-full object-contain"
        onLoad={(event) => {
          const img = event.currentTarget;
          if (img.naturalWidth > 0 && img.naturalHeight > 0) {
            setMeasured({ src, w: img.naturalWidth, h: img.naturalHeight });
          }
        }}
      />

      {hasAnnotations && size && annotations && (
        <svg
          viewBox={`0 0 ${size.w} ${size.h}`}
          preserveAspectRatio="xMidYMid meet"
          className="pointer-events-none absolute inset-0 h-full w-full"
          xmlns="http://www.w3.org/2000/svg"
        >
          {annotations.map((shape) => {
            const stroke = shape.strokeWidth * Math.min(size.w, size.h);
            if (shape.type === 'arrow') {
              const x1 = shape.x1 * size.w;
              const y1 = shape.y1 * size.h;
              const x2 = shape.x2 * size.w;
              const y2 = shape.y2 * size.h;
              const headLen = Math.max(stroke * 3.5, Math.min(size.w, size.h) * 0.015);
              return (
                <g key={shape.id}>
                  <path
                    d={`M${x1},${y1} L${x2},${y2}`}
                    stroke={shape.color}
                    strokeWidth={stroke}
                    strokeLinecap="round"
                    fill="none"
                  />
                  <polygon
                    points={arrowheadPoints(x1, y1, x2, y2, headLen)}
                    fill={shape.color}
                  />
                </g>
              );
            }
            if (shape.type === 'circle') {
              const cx = shape.x1 * size.w;
              const cy = shape.y1 * size.h;
              const radius = Math.hypot((shape.x2 - shape.x1) * size.w, (shape.y2 - shape.y1) * size.h);
              return (
                <circle
                  key={shape.id}
                  cx={cx}
                  cy={cy}
                  r={radius}
                  stroke={shape.color}
                  strokeWidth={stroke}
                  fill={shape.fill || 'none'}
                />
              );
            }
            if (shape.type === 'freehand' && shape.path) {
              return (
                <path
                  key={shape.id}
                  d={scalePath(shape.path, size.w, size.h)}
                  stroke={shape.color}
                  strokeWidth={stroke}
                  fill="none"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              );
            }
            if (shape.type === 'text') {
              const fontSize = (shape.fontSize ?? 0.03) * Math.min(size.w, size.h);
              return (
                <text
                  key={shape.id}
                  x={shape.x1 * size.w}
                  y={shape.y1 * size.h}
                  fill={shape.fill || shape.color}
                  fontSize={fontSize}
                  fontFamily="Inter, sans-serif"
                  dominantBaseline="hanging"
                >
                  {shape.text || ''}
                </text>
              );
            }
            return (
              <rect
                key={shape.id}
                x={Math.min(shape.x1, shape.x2) * size.w}
                y={Math.min(shape.y1, shape.y2) * size.h}
                width={Math.abs(shape.x2 - shape.x1) * size.w}
                height={Math.abs(shape.y2 - shape.y1) * size.h}
                stroke={shape.color}
                strokeWidth={stroke}
                fill={shape.fill || 'none'}
              />
            );
          })}
        </svg>
      )}
    </div>
  );
}
