import type { CSSProperties, ReactNode } from "react";
import clsx from "clsx";

/**
 * BuffetApp allergen & dietary-tag icon set.
 *
 * Original line icons drawn on a 24×24 grid (safe area 2–22), 1.5 stroke,
 * round caps/joins, `currentColor`. Pure SVG, no hooks: safe to render from
 * Server Components.
 */

// ---------------------------------------------------------------------------
// Codes
// ---------------------------------------------------------------------------

export const ALLERGEN_CODES = [
  "gluten",
  "crustaceans",
  "eggs",
  "fish",
  "peanuts",
  "soy",
  "milk",
  "nuts",
  "celery",
  "mustard",
  "sesame",
  "sulphites",
  "lupin",
  "molluscs",
] as const;

export type AllergenCode = (typeof ALLERGEN_CODES)[number];

export const TAG_CODES = [
  "vegetarian",
  "vegan",
  "gluten_free",
  "spicy_1",
  "spicy_2",
  "spicy_3",
  "new",
  "recommended",
] as const;

export type TagCode = (typeof TAG_CODES)[number];

// ---------------------------------------------------------------------------
// Colours (tuned for #141418 surfaces; glyph uses the full hue, the badge
// circle uses the same hue at 16 % with a 30 % inner ring)
// ---------------------------------------------------------------------------

export const ALLERGEN_COLORS: Record<AllergenCode, string> = {
  gluten: "#E3AE5E",
  crustaceans: "#F2856D",
  eggs: "#F5D76E",
  fish: "#62A6EA",
  peanuts: "#D98B55",
  soy: "#9ACD6A",
  milk: "#DCE4EE",
  nuts: "#C0896B",
  celery: "#5DC48C",
  mustard: "#CFC94A",
  sesame: "#E6D5B0",
  sulphites: "#D06A9A",
  lupin: "#9C8CF0",
  molluscs: "#4CC3C4",
};

export const TAG_COLORS: Record<TagCode, string> = {
  vegetarian: "#8BCB6B",
  vegan: "#3FC08A",
  gluten_free: "#E7B866",
  spicy_1: "#F2654E",
  spicy_2: "#F2654E",
  spicy_3: "#F2654E",
  new: "#8EC5FF",
  recommended: "#D8B67A",
};

// ---------------------------------------------------------------------------
// Glyph data
//
// Each glyph is a list of primitives:
//   ["p", d]                     stroked path
//   ["c", cx, cy, r]             stroked circle
//   ["dot", cx, cy, r]           small filled accent dot
//   ["g", transform, children]   group (rotate / translate only)
//   ["gs", transform, strokeWidth, children]  scaled group; strokeWidth is
//                                compensated so the visual weight stays 1.5
// ---------------------------------------------------------------------------

type GlyphNode =
  | readonly ["p", string]
  | readonly ["c", number, number, number]
  | readonly ["dot", number, number, number]
  | readonly ["g", string, readonly GlyphNode[]]
  | readonly ["gs", string, number, readonly GlyphNode[]];

type Glyph = readonly GlyphNode[];

const ALLERGEN_GLYPHS: Record<AllergenCode, Glyph> = {
  gluten: [
    ["p", "M12 21V6.8"],
    ["p", "M12 6.8C10.7 5.7 10.7 3.8 12 2.8C13.3 3.8 13.3 5.7 12 6.8Z"],
    ["p", "M12 9.2Q10.52 6.66 7.6 6.4Q9.08 8.94 12 9.2Z"],
    ["p", "M12 9.2Q13.48 6.66 16.4 6.4Q14.92 8.94 12 9.2Z"],
    ["p", "M12 12.8Q10.52 10.26 7.6 10Q9.08 12.54 12 12.8Z"],
    ["p", "M12 12.8Q13.48 10.26 16.4 10Q14.92 12.54 12 12.8Z"],
    ["p", "M12 16.4Q10.52 13.86 7.6 13.6Q9.08 16.14 12 16.4Z"],
    ["p", "M12 16.4Q13.48 13.86 16.4 13.6Q14.92 16.14 12 16.4Z"],
  ],
  crustaceans: [
    ["p", "M15.24 4.98A8 8 0 1 0 18.16 18.16L15.33 15.33A4 4 0 1 1 13.87 8.74"],
    ["p", "M15.24 4.98C17.6 5.6 18 8.4 13.87 8.74"],
    ["p", "M8.5 12.5H4.5M9.67 15.33L6.84 18.16M12.5 16.5V20.5M9.67 9.67L6.84 6.84"],
    ["p", "M16.75 16.75Q18.8 18.05 21 17.3Q19.1 15.95 16.75 16.75Z"],
    ["p", "M16.75 16.75Q17.31 14.25 19.6 13.1Q19.04 15.6 16.75 16.75Z"],
    ["p", "M17.2 6.2C19.3 6.3 20.5 7.6 20.9 9.6M16.6 5.1C18.4 3.9 19.9 3.7 21 4.3"],
    ["dot", 15.6, 6.9, 0.75],
  ],
  eggs: [
    ["p", "M12 3C8.4 3 5.5 8.6 5.5 13.6C5.5 17.8 8.4 21 12 21C15.6 21 18.5 17.8 18.5 13.6C18.5 8.6 15.6 3 12 3Z"],
    ["p", "M8.6 13.2C8.7 11.2 9.3 9.4 10.3 8"],
  ],
  fish: [
    ["p", "M20.5 12C18 7.6 11 7 7 12C11 17 18 16.4 20.5 12Z"],
    ["p", "M7 12L3.5 8.6Q4.6 12 3.5 15.4Z"],
    ["p", "M13.6 9.2Q12.6 12 13.6 14.8"],
    ["dot", 17, 11.2, 0.85],
  ],
  peanuts: [
    [
      "g",
      "rotate(-35 12 12)",
      [
        ["p", "M9.3 12C7.2 10.6 7.6 3.8 12 3.8C16.4 3.8 16.8 10.6 14.7 12C17 13.6 16.8 20.4 12 20.4C7.2 20.4 7 13.6 9.3 12Z"],
        ["dot", 10.8, 7, 0.6],
        ["dot", 13.2, 8.6, 0.6],
        ["dot", 11, 15.4, 0.6],
        ["dot", 13.3, 17, 0.6],
      ],
    ],
  ],
  soy: [
    [
      "g",
      "rotate(-35 12 12)",
      [
        ["p", "M7.5 8.6H16.5A3.4 3.4 0 0 1 16.5 15.4H7.5A3.4 3.4 0 0 1 7.5 8.6Z"],
        ["c", 7.8, 12, 1.8],
        ["c", 12, 12, 1.8],
        ["c", 16.2, 12, 1.8],
        ["p", "M19.9 12H21.6"],
      ],
    ],
  ],
  milk: [
    ["p", "M9.5 3H14.5V5.5H9.5Z"],
    ["p", "M10 5.5V8L7.5 11V19.5Q7.5 21 9 21H15Q16.5 21 16.5 19.5V11L14 8V5.5"],
    ["p", "M7.5 14Q9.75 12.8 12 14T16.5 14"],
  ],
  nuts: [
    ["p", "M12 3.5C14.6 5.4 18.5 8.8 18.5 13.6C18.5 17.6 15.6 20.5 12 20.5C8.4 20.5 5.5 17.6 5.5 13.6C5.5 8.8 9.4 5.4 12 3.5Z"],
    ["p", "M6.2 16.4Q12 14.4 17.8 16.4"],
    ["p", "M8.6 12.4Q8.9 9.8 10.8 7.8"],
    ["dot", 9.6, 18.2, 0.6],
    ["dot", 12, 18.7, 0.6],
    ["dot", 14.4, 18.2, 0.6],
  ],
  celery: [
    ["p", "M8.5 21C8 17 7.6 13.6 7 10.2M15.5 21C16 17 16.4 13.6 17 10.2M8.5 21Q12 22 15.5 21"],
    ["p", "M10.9 21.2L10.5 10.5M13.1 21.2L13.5 10.5"],
    ["p", "M7 10.2Q4.4 8.6 5 5.4Q7.6 6.6 7 10.2"],
    ["p", "M12 9.2Q10 6.2 12 3Q14 6.2 12 9.2"],
    ["p", "M17 10.2Q19.6 8.6 19 5.4Q16.4 6.6 17 10.2"],
  ],
  mustard: [
    ["p", "M10.5 6.5V4.5Q10.5 3.5 11.5 3.5H12.5Q13.5 3.5 13.5 4.5V6.5"],
    ["p", "M7.2 6.5H16.8Q17.8 6.5 17.8 7.5V8Q17.8 9 16.8 9H7.2Q6.2 9 6.2 8V7.5Q6.2 6.5 7.2 6.5Z"],
    ["p", "M7.4 9C5.8 11.8 5.8 17.6 7.6 20.5H16.4C18.2 17.6 18.2 11.8 16.6 9"],
    ["p", "M6.5 12.2H17.5M6.5 17.2H17.5"],
    ["dot", 9.4, 14.7, 0.85],
    ["dot", 12, 14.7, 0.85],
    ["dot", 14.6, 14.7, 0.85],
  ],
  sesame: [
    ["g", "translate(8.2 8) rotate(-30)", [["p", "M0 -3C1.2 -1.8 1.7 0.6 1.5 1.6C1.3 2.8 -1.3 2.8 -1.5 1.6C-1.7 0.6 -1.2 -1.8 0 -3Z"]]],
    ["g", "translate(15.6 7.6) rotate(28)", [["p", "M0 -3C1.2 -1.8 1.7 0.6 1.5 1.6C1.3 2.8 -1.3 2.8 -1.5 1.6C-1.7 0.6 -1.2 -1.8 0 -3Z"]]],
    ["g", "translate(6.7 15.9) rotate(-105)", [["p", "M0 -3C1.2 -1.8 1.7 0.6 1.5 1.6C1.3 2.8 -1.3 2.8 -1.5 1.6C-1.7 0.6 -1.2 -1.8 0 -3Z"]]],
    ["g", "translate(12 12.1) rotate(6)", [["p", "M0 -3C1.2 -1.8 1.7 0.6 1.5 1.6C1.3 2.8 -1.3 2.8 -1.5 1.6C-1.7 0.6 -1.2 -1.8 0 -3Z"]]],
    ["g", "translate(16.9 16.6) rotate(72)", [["p", "M0 -3C1.2 -1.8 1.7 0.6 1.5 1.6C1.3 2.8 -1.3 2.8 -1.5 1.6C-1.7 0.6 -1.2 -1.8 0 -3Z"]]],
  ],
  sulphites: [
    ["p", "M4 3.5H14M4 3.5C3.8 8 5 11.5 9 11.5C13 11.5 14.2 8 14 3.5"],
    ["p", "M4.4 7H13.6"],
    ["p", "M9 11.5V19.5M5.5 20H12.5"],
    ["c", 18, 10, 1.6],
    ["p", "M19.1 8.8L20.4 7.1M19.1 11.2L20.4 12.9"],
    ["dot", 20.9, 6.4, 0.8],
    ["dot", 20.9, 13.6, 0.8],
  ],
  lupin: [
    ["p", "M12 21V14"],
    ["p", "M8.6 13.2Q10.2 14.8 12 13.2Q13.8 14.8 15.4 13.2"],
    ["p", "M9.3 10.5Q10.7 12 12 10.5Q13.3 12 14.7 10.5"],
    ["p", "M10 7.8Q11 9.1 12 7.8Q13 9.1 14 7.8"],
    ["p", "M10.8 5.3Q11.4 6.3 12 5.3Q12.6 6.3 13.2 5.3"],
    ["dot", 12, 3.4, 0.8],
    ["p", "M12 18Q9 18.6 6.5 17M12 18Q15 18.6 17.5 17M12 18Q10 16 8.2 15.2M12 18Q14 16 15.8 15.2"],
  ],
  molluscs: [
    ["p", "M12 18.5L4.6 12.2C4.2 7.2 7.8 4 12 4C16.2 4 19.8 7.2 19.4 12.2Z"],
    ["p", "M11.03 15.14L8.2 5.3M12 15V4M12.97 15.14L15.8 5.3M10.07 15.58L5.3 8.4M13.93 15.58L18.7 8.4"],
    ["p", "M9.6 18.5H14.4L13.6 20.6H10.4Z"],
  ],
};

/** Shared chili — repeated for spicy_1/2/3. Spans x 5.5–18.5. */
const CHILI: Glyph = [
  ["p", "M14.6 9.2C17.6 10.4 17.6 14.4 14.8 17C12.4 19.2 8.6 20.4 5.5 19.8C8.6 18.4 10.6 16.4 11.6 13.2C12.2 11.2 13 9.6 14.6 9.2Z"],
  ["p", "M12.6 9.6Q14.4 7.4 17 9.6"],
  ["p", "M14.8 8.4Q14.8 5.8 17.2 4.2"],
];

const TAG_GLYPHS: Record<Exclude<TagCode, "spicy_1" | "spicy_2" | "spicy_3">, Glyph> = {
  vegetarian: [
    ["p", "M5 19C5 10.4 10 5 19.5 4.5C19 14 13.6 19 5 19Z"],
    ["p", "M5 19L14.5 9.5M9.4 14.6V11.2M12 12H15.2"],
    ["p", "M5 19L3.5 20.5"],
  ],
  vegan: [
    ["c", 12, 12, 9.25],
    ["p", "M12 17.5V11"],
    ["p", "M12 11Q8 11.6 7 7.4Q11 6.8 12 11Z"],
    ["p", "M12 11Q16 11.6 17 7.4Q13 6.8 12 11Z"],
  ],
  gluten_free: [
    ["c", 12, 12, 9.25],
    ["p", "M12 18V8.6"],
    ["p", "M12 8.6C11.1 7.8 11.1 6.3 12 5.6C12.9 6.3 12.9 7.8 12 8.6Z"],
    ["p", "M12 11.6Q10.95 9.71 8.8 9.5Q9.85 11.39 12 11.6Z"],
    ["p", "M12 11.6Q13.05 9.71 15.2 9.5Q14.15 11.39 12 11.6Z"],
    ["p", "M12 14.6Q10.95 12.71 8.8 12.5Q9.85 14.39 12 14.6Z"],
    ["p", "M12 14.6Q13.05 12.71 15.2 12.5Q14.15 14.39 12 14.6Z"],
    ["p", "M5.5 5.5L18.5 18.5"],
  ],
  new: [
    ["p", "M10 6Q10.8 12.2 17 13Q10.8 13.8 10 20Q9.2 13.8 3 13Q9.2 12.2 10 6Z"],
    ["p", "M17.5 3Q17.8 5.7 20.5 6Q17.8 6.3 17.5 9Q17.2 6.3 14.5 6Q17.2 5.7 17.5 3Z"],
    ["dot", 19.6, 11, 0.8],
  ],
  recommended: [
    ["c", 12, 9.5, 6.5],
    ["p", "M12 5.7L12.94 8.11L15.52 8.26L13.52 9.89L14.17 12.39L12 11L9.83 12.39L10.48 9.89L8.48 8.26L11.06 8.11Z"],
    ["p", "M8.6 15L7.5 21L9.8 19.8L11.2 21.6L12 16"],
    ["p", "M15.4 15L16.5 21L14.2 19.8L12.8 21.6L12 16"],
  ],
};

/** Horizontal step between repeated chilies, in viewBox units. */
const CHILI_STEP = 12;

function spicyLevel(code: TagCode): 0 | 1 | 2 | 3 {
  if (code === "spicy_1") return 1;
  if (code === "spicy_2") return 2;
  if (code === "spicy_3") return 3;
  return 0;
}

/** Width of a tag glyph's viewBox (24 for all, wider for spicy_2/3). */
export function tagGlyphViewBoxWidth(code: TagCode): number {
  const level = spicyLevel(code);
  return level > 1 ? 24 + (level - 1) * CHILI_STEP : 24;
}

// ---------------------------------------------------------------------------
// Rendering
// ---------------------------------------------------------------------------

function renderNodes(nodes: Glyph, keyPrefix: string): ReactNode[] {
  return nodes.map((node, i) => {
    const key = `${keyPrefix}${i}`;
    switch (node[0]) {
      case "p":
        return <path key={key} d={node[1]} />;
      case "c":
        return <circle key={key} cx={node[1]} cy={node[2]} r={node[3]} />;
      case "dot":
        return <circle key={key} cx={node[1]} cy={node[2]} r={node[3]} fill="currentColor" stroke="none" />;
      case "g":
        return (
          <g key={key} transform={node[1]}>
            {renderNodes(node[2], `${key}-`)}
          </g>
        );
      case "gs":
        return (
          <g key={key} transform={node[1]} strokeWidth={node[2]}>
            {renderNodes(node[3], `${key}-`)}
          </g>
        );
    }
  });
}

type SvgFrameProps = {
  viewBoxWidth?: number;
  className?: string;
  style?: CSSProperties;
  title?: string;
  children: ReactNode;
};

function SvgFrame({ viewBoxWidth = 24, className, style, title, children }: SvgFrameProps) {
  const a11y = title
    ? ({ role: "img", "aria-label": title } as const)
    : ({ "aria-hidden": true, focusable: false } as const);
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox={`0 0 ${viewBoxWidth} 24`}
      width={viewBoxWidth}
      height={24}
      fill="none"
      stroke="currentColor"
      strokeWidth={1.5}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={clsx("shrink-0", className)}
      style={style}
      {...a11y}
    >
      {title ? <title>{title}</title> : null}
      {children}
    </svg>
  );
}

export type GlyphProps<C extends string> = {
  code: C;
  className?: string;
  style?: CSSProperties;
  /** When given, the icon is exposed to assistive tech with this name. */
  title?: string;
};

export function AllergenGlyph({ code, className, style, title }: GlyphProps<AllergenCode>) {
  return (
    <SvgFrame className={className} style={style} title={title}>
      {renderNodes(ALLERGEN_GLYPHS[code], code)}
    </SvgFrame>
  );
}

/**
 * Tag glyph. `spicy_2` / `spicy_3` are wider than tall (repeated chili):
 * size them by height (e.g. `h-5 w-auto`) to keep the aspect ratio.
 */
export function TagGlyph({ code, className, style, title }: GlyphProps<TagCode>) {
  const level = spicyLevel(code);
  let content: ReactNode;
  if (level === 0) {
    content = renderNodes(TAG_GLYPHS[code as keyof typeof TAG_GLYPHS], code);
  } else {
    content = Array.from({ length: level }, (_, i) => (
      <g key={i} transform={i === 0 ? undefined : `translate(${i * CHILI_STEP} 0)`}>
        {renderNodes(CHILI, `chili${i}-`)}
      </g>
    ));
  }
  return (
    <SvgFrame viewBoxWidth={tagGlyphViewBoxWidth(code)} className={className} style={style} title={title}>
      {content}
    </SvgFrame>
  );
}

// ---------------------------------------------------------------------------
// Badges
// ---------------------------------------------------------------------------

export type BadgeSize = "sm" | "md" | "lg";

const SIZES: Record<BadgeSize, { box: number; glyph: number; text: string; gap: string; padX: number }> = {
  sm: { box: 20, glyph: 14, text: "text-xs", gap: "gap-1.5", padX: 3 },
  md: { box: 28, glyph: 18, text: "text-sm", gap: "gap-2", padX: 5 },
  lg: { box: 40, glyph: 26, text: "text-base", gap: "gap-2.5", padX: 7 },
};

/** `#RRGGBB` + alpha (0–1) → `#RRGGBBAA`. */
function withAlpha(hex: string, alpha: number): string {
  const a = Math.round(alpha * 255)
    .toString(16)
    .padStart(2, "0");
  return `${hex}${a}`;
}

function tintStyle(color: string): CSSProperties {
  return {
    color,
    backgroundColor: withAlpha(color, 0.16),
    boxShadow: `inset 0 0 0 1px ${withAlpha(color, 0.3)}`,
  };
}

export type AllergenBadgeProps = {
  code: AllergenCode;
  /** Localised, human-readable name (used for aria-label and tooltip). */
  label: string;
  size?: BadgeSize;
  showLabel?: boolean;
  className?: string;
};

export function AllergenBadge({ code, label, size = "md", showLabel = false, className }: AllergenBadgeProps) {
  const s = SIZES[size];
  const color = ALLERGEN_COLORS[code];
  return (
    <span className={clsx("inline-flex items-center align-middle", s.gap, className)} title={label}>
      <span
        role="img"
        aria-label={label}
        className="inline-flex shrink-0 items-center justify-center rounded-full"
        style={{ width: s.box, height: s.box, ...tintStyle(color) }}
      >
        <AllergenGlyph code={code} style={{ width: s.glyph, height: s.glyph }} />
      </span>
      {showLabel ? (
        <span aria-hidden="true" className={clsx(s.text, "leading-tight text-[#F4F1EA]")}>
          {label}
        </span>
      ) : null}
    </span>
  );
}

export type TagBadgeProps = {
  code: TagCode;
  /** Localised, human-readable name (used for aria-label and tooltip). */
  label: string;
  size?: BadgeSize;
  showLabel?: boolean;
  className?: string;
};

export function TagBadge({ code, label, size = "md", showLabel = false, className }: TagBadgeProps) {
  const s = SIZES[size];
  const color = TAG_COLORS[code];
  const glyphWidth = (s.glyph * tagGlyphViewBoxWidth(code)) / 24;
  const padX = (s.box - s.glyph) / 2;
  return (
    <span
      role="img"
      aria-label={label}
      title={label}
      className={clsx("inline-flex shrink-0 items-center rounded-full align-middle", s.gap, className)}
      style={{
        height: s.box,
        minWidth: s.box,
        paddingLeft: padX,
        paddingRight: showLabel ? padX + s.padX : padX,
        ...tintStyle(color),
      }}
    >
      <TagGlyph code={code} style={{ width: glyphWidth, height: s.glyph }} />
      {showLabel ? (
        <span aria-hidden="true" className={clsx(s.text, "font-medium leading-none text-[#F4F1EA]")}>
          {label}
        </span>
      ) : null}
    </span>
  );
}
