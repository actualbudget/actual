// Size rules for the X axis on dashboard cards. A card can be resized down to
// a sliver, so the axis has to give way before it squeezes out the chart.

// Smaller than the full report so more labels fit side by side
export const COMPACT_X_AXIS_FONT_SIZE = 11;

// Short tick lines so the labels sit close to the chart
export const COMPACT_X_AXIS_TICK_SIZE = 4;

// Just enough height for one line of flat labels below the short tick lines
export const COMPACT_X_AXIS_HEIGHT = 16;

// Below this the axis would take a large share of the chart's height
const MIN_CHART_HEIGHT_FOR_X_AXIS = 120;

// Rough width of one Latin character at the compact font size
const CHARACTER_WIDTH = 6.5;

// Labels shorter than this (before the ellipsis) don't identify anything
const MIN_VISIBLE_CHARACTERS = 3;

// Breathing room between neighbouring labels
const LABEL_GAP = 6;

const graphemeSegmenter = new Intl.Segmenter(undefined, {
  granularity: 'grapheme',
});

// Emoji and CJK characters render about twice as wide as Latin letters
const WIDE_GRAPHEME =
  /\p{Extended_Pictographic}|\p{Regional_Indicator}|\p{Script=Han}|\p{Script=Hiragana}|\p{Script=Katakana}|\p{Script=Hangul}/u;

function getGraphemeWidth(grapheme: string) {
  return WIDE_GRAPHEME.test(grapheme) ? 2 : 1;
}

// Splits by visible character so emoji like flags and families stay whole
function splitGraphemes(value: string) {
  return Array.from(graphemeSegmenter.segment(value), s => s.segment);
}

// Counts visible characters, so a family emoji counts as one and not eleven
export function countGraphemes(value: string) {
  return splitGraphemes(value).length;
}

export function hasRoomForCompactXAxis(chartHeight: number) {
  return chartHeight >= MIN_CHART_HEIGHT_FOR_X_AXIS;
}

// How many Latin characters fit under one bar when every bar gets a label
export function getCompactLabelCapacity(chartWidth: number, count: number) {
  if (count === 0) {
    return 0;
  }
  return Math.floor((chartWidth / count - LABEL_GAP) / CHARACTER_WIDTH);
}

// Category labels are only useful when each one keeps a few characters
export function canFitCompactCategoryLabels(capacity: number) {
  // One unit is reserved for the ellipsis
  return capacity - 1 >= MIN_VISIBLE_CHARACTERS;
}

// Shortens a label to the given width, keeping emoji and flags whole
export function truncateToCapacity(value: string, capacity: number) {
  const graphemes = splitGraphemes(value);
  const totalWidth = graphemes.reduce(
    (sum, grapheme) => sum + getGraphemeWidth(grapheme),
    0,
  );
  if (totalWidth <= capacity) {
    return value;
  }

  let used = 0;
  let result = '';
  for (const grapheme of graphemes) {
    const graphemeWidth = getGraphemeWidth(grapheme);
    // Leave one unit for the ellipsis
    if (used + graphemeWidth > capacity - 1) {
      break;
    }
    used += graphemeWidth;
    result += grapheme;
  }
  return `${result.trimEnd()}…`;
}
