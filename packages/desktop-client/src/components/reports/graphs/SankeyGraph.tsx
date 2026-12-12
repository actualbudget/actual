import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { CSSProperties, KeyboardEvent } from 'react';
import { Trans } from 'react-i18next';

import { AlignedText } from '@actual-app/components/aligned-text';
import { Button } from '@actual-app/components/button';
import { useResponsive } from '@actual-app/components/hooks/useResponsive';
import { theme } from '@actual-app/components/theme';
import { css, keyframes } from '@emotion/css';
import { t } from 'i18next';
import {
  Layer,
  Rectangle,
  ResponsiveContainer,
  Sankey,
  Tooltip,
} from 'recharts';
import type { SankeyData } from 'recharts/types/chart/Sankey';

import { FinancialText } from '#components/FinancialText';
import { Container } from '#components/reports/Container';
import type { SankeyNodeDrilldown } from '#components/reports/spreadsheets/sankey-spreadsheet';
import { useFormat } from '#hooks/useFormat';
import type { UseFormatResult } from '#hooks/useFormat';
import { usePrivacyMode } from '#hooks/usePrivacyMode';
import { useReducedMotion } from '#hooks/useReducedMotion';

const fadeIn = keyframes({
  from: { opacity: 0 },
  to: { opacity: 1 },
});

// kept invisible until the card scrolls into view
const hiddenClass = css({ opacity: 0 });

// A link's hit area is its stroke, not its fill (the path itself has
// `fill="none"`) - below this width a small-value link becomes both
// invisible and effectively unclickable, so floor it.
const MIN_LINK_WIDTH = 2;

// stagger the load fade-in left-to-right, keyed off horizontal position
function fadeInClass(fraction: number) {
  const delay = Math.max(0, Math.min(1, fraction)) * 0.3;
  return css({
    animation: `${fadeIn} 0.3s ease-out ${delay}s both`,
  });
}

type SankeyGraphNode = SankeyData['nodes'][number] & {
  value: number;
  percentageLabel?: string;
  key: string;
  color?: string;
  drilldown?: SankeyNodeDrilldown;
  incomingLinkDrilldown?: SankeyNodeDrilldown;
  inflow?: number;
  outflow?: number;
};

type SankeyLinkPayload = {
  source: SankeyGraphNode;
  target: SankeyGraphNode;
  value: number;
  color?: string;
  drilldowns?: SankeyNodeDrilldown[];
  tooltipInfo?: Array<{ name: string; value: number }>;
};

type SankeyInspection = {
  name: string;
  value: number;
  inflow?: number;
  outflow?: number;
  breakdown?: Array<{ name: string; value: number }>;
  drilldowns: SankeyNodeDrilldown[];
  trigger?: SVGElement;
  triggerKey?: string;
  focusOnOpen?: boolean;
};

// A link's two endpoint keys, stable across re-renders even if `data.nodes`/
// `data.links` get reordered (unlike a raw array index).
function linkKey(source: { key: string }, target: { key: string }) {
  return `${source.key}->${target.key}`;
}

function handleActivationKey(
  event: KeyboardEvent<SVGElement>,
  action: (trigger: SVGElement, focusOnOpen: boolean) => void,
) {
  if (event.key === 'Enter' || event.key === ' ') {
    event.preventDefault();
    action(event.currentTarget, true);
  }
}

function focusChartMark(key: string, viewport: HTMLDivElement | null) {
  if (!viewport) return false;
  const mark = Array.from(
    viewport.querySelectorAll<SVGElement>('[data-sankey-control-key]'),
  ).find(
    element =>
      element.dataset.sankeyControlKey === key && element.tabIndex >= 0,
  );
  if (!mark) return false;
  mark.focus();
  return true;
}

function restoreFocusToChartControl(
  trigger: SVGElement | undefined,
  triggerKey: string | undefined,
  viewport: HTMLDivElement | null,
) {
  if (triggerKey) {
    if (focusChartMark(triggerKey, viewport)) return;
  } else if (trigger?.isConnected && trigger.tabIndex >= 0) {
    trigger.focus();
    return;
  }
  const fallbackControl = viewport?.querySelector<SVGElement>(
    '[role="button"][tabindex="0"]',
  );
  if (fallbackControl) {
    fallbackControl.focus();
  } else {
    viewport?.focus();
  }
}

type RestoreFocusOnResizeProps = {
  width: number;
  height: number;
  viewport: HTMLDivElement | null;
  focusedControlKey: { current: string | undefined };
};

function RestoreFocusOnResize({
  width,
  height,
  viewport,
  focusedControlKey,
}: RestoreFocusOnResizeProps) {
  const previousSize = useRef({ width, height });

  useLayoutEffect(() => {
    const didResize =
      previousSize.current.width !== width ||
      previousSize.current.height !== height;
    previousSize.current = { width, height };
    if (!didResize || !viewport || viewport.contains(document.activeElement)) {
      return;
    }

    const key = focusedControlKey.current;
    if (key) focusChartMark(key, viewport);
  }, [width, height, viewport, focusedControlKey]);

  return null;
}

type SankeyLinkProps = {
  sourceX: number;
  sourceY: number;
  sourceControlX: number;
  targetX: number;
  targetY: number;
  targetControlX: number;
  linkWidth: number;
  containerWidth: number;
  phase: 'waiting' | 'animating' | 'done';
  payload: SankeyLinkPayload;
  isHovered: boolean;
  onMouseEnter: () => void;
  onMouseLeave: () => void;
  onDrilldownClick?: (drilldowns: SankeyNodeDrilldown[]) => void;
  onInspect?: (inspection: SankeyInspection) => void;
  onFocus?: (payload: SankeyLinkPayload) => void;
  onBlur?: () => void;
};

function SankeyLink({
  sourceX,
  sourceY,
  sourceControlX,
  targetX,
  targetY,
  targetControlX,
  linkWidth,
  containerWidth,
  phase,
  payload,
  isHovered,
  onMouseEnter,
  onMouseLeave,
  onDrilldownClick,
  onInspect,
  onFocus,
  onBlur,
}: SankeyLinkProps) {
  const reducedMotion = useReducedMotion();

  if (payload.value <= 0) {
    return null;
  }
  const linkColor = payload.color ?? theme.reportsGray;
  const strokeWidth = Math.max(linkWidth, MIN_LINK_WIDTH);
  const strokeOpacity = isHovered ? 1 : 0.6;
  // use the link's midpoint so it eases in with the columns it spans
  const fraction = (sourceX + targetX) / 2 / containerWidth;
  // a link is drilldownable if either endpoint maps to a real entity -
  // e.g. a category -> account link filters by both, but a link into an
  // aggregated "Other" node still filters by whichever side is real
  const drilldowns =
    payload.drilldowns ??
    [
      payload.source.drilldown,
      payload.target.drilldown ??
        (payload.source.drilldown && payload.target.incomingLinkDrilldown),
    ].filter((drilldown): drilldown is SankeyNodeDrilldown =>
      Boolean(drilldown),
    );
  const canActivate = Boolean(
    onInspect || (onDrilldownClick && drilldowns.length > 0),
  );
  const handleActivate = (trigger?: SVGElement, focusOnOpen = false) =>
    onInspect
      ? onInspect({
          name: `${payload.source.name ?? ''} → ${payload.target.name ?? ''}`,
          value: payload.value,
          breakdown: payload.tooltipInfo,
          drilldowns,
          triggerKey: linkKey(payload.source, payload.target),
          ...(trigger ? { trigger, focusOnOpen } : {}),
        })
      : onDrilldownClick && drilldowns.length > 0
        ? onDrilldownClick(drilldowns)
        : undefined;

  return (
    <path
      className={
        reducedMotion || phase === 'done'
          ? undefined
          : phase === 'animating'
            ? fadeInClass(fraction)
            : hiddenClass
      }
      d={`M${sourceX},${sourceY} C${sourceControlX},${sourceY} ${targetControlX},${targetY} ${targetX},${targetY}`}
      data-sankey-control-key={linkKey(payload.source, payload.target)}
      fill="none"
      stroke={linkColor}
      strokeWidth={strokeWidth}
      strokeOpacity={strokeOpacity}
      cursor={canActivate ? 'pointer' : 'default'}
      role={canActivate ? 'button' : undefined}
      tabIndex={canActivate ? 0 : undefined}
      aria-label={
        canActivate
          ? `${payload.source.name || payload.source.key} → ${payload.target.name || payload.target.key}`
          : undefined
      }
      onClick={event => handleActivate(event.currentTarget)}
      onKeyDown={
        canActivate
          ? event => handleActivationKey(event, handleActivate)
          : undefined
      }
      onFocus={canActivate ? () => onFocus?.(payload) : undefined}
      onBlur={canActivate ? onBlur : undefined}
      onMouseEnter={onMouseEnter}
      onMouseLeave={onMouseLeave}
      style={{ transition: 'stroke-opacity 0.2s ease' }}
    />
  );
}

type SankeyNodeProps = {
  x: number;
  y: number;
  width: number;
  height: number;
  payload: SankeyGraphNode;
  containerWidth: number;
  phase: 'waiting' | 'animating' | 'done';
  showPercentages?: boolean;
  showNumericLabels: boolean;
  isCompact: boolean;
  color?: string;
  onDrilldownClick?: (drilldowns: SankeyNodeDrilldown[]) => void;
  onInspect?: (inspection: SankeyInspection) => void;
  onFocus?: () => void;
  onMouseEnter?: () => void;
  onMouseLeave?: () => void;
};
function SankeyNode({
  x,
  y,
  width,
  height,
  payload,
  containerWidth,
  phase,
  showPercentages,
  showNumericLabels,
  isCompact,
  onDrilldownClick,
  onInspect,
  onFocus,
  onMouseEnter,
  onMouseLeave,
}: SankeyNodeProps) {
  const privacyMode = usePrivacyMode();
  const format = useFormat();
  const reducedMotion = useReducedMotion();

  if (payload.value <= 0) {
    return null;
  }
  const isOut = x + width + 6 > containerWidth;
  const { drilldown } = payload;
  const canActivate = Boolean(onInspect || (onDrilldownClick && drilldown));
  const handleActivate = (trigger?: SVGElement, focusOnOpen = false) =>
    onInspect
      ? onInspect({
          name: payload.name ?? '',
          value: payload.value,
          inflow: payload.inflow,
          outflow: payload.outflow,
          drilldowns: drilldown ? [drilldown] : [],
          triggerKey: payload.key,
          ...(trigger ? { trigger, focusOnOpen } : {}),
        })
      : onDrilldownClick && drilldown
        ? onDrilldownClick([drilldown])
        : undefined;

  const fillColor = payload.color ?? theme.reportsBlue;
  const name = payload.name || '';
  const nameCharacters = Array.from(name);
  const label =
    isCompact && nameCharacters.length > 11
      ? `${nameCharacters.slice(0, 9).join('')}..`
      : name;

  const renderText = (
    text: string,
    yOffset: number,
    fontSize = 13,
    opacity = 1,
    fontFamily?: string,
    yBase = y,
  ) => (
    <text
      textAnchor={isOut ? 'end' : 'start'}
      x={isOut ? x - 6 : x + width + 6}
      y={yBase + yOffset}
      fontSize={fontSize}
      strokeOpacity={opacity}
      fill={theme.pageText}
      fontFamily={fontFamily}
    >
      {text}
    </text>
  );

  return (
    <Layer
      className={
        reducedMotion || phase === 'done'
          ? undefined
          : phase === 'animating'
            ? fadeInClass(x / containerWidth)
            : hiddenClass
      }
      data-sankey-control-key={payload.key}
      cursor={canActivate ? 'pointer' : 'default'}
      role={canActivate ? 'button' : undefined}
      tabIndex={canActivate ? 0 : undefined}
      aria-label={canActivate ? name || payload.key : undefined}
      onClick={event => handleActivate(event.currentTarget)}
      onKeyDown={
        canActivate
          ? event => handleActivationKey(event, handleActivate)
          : undefined
      }
      onFocus={canActivate ? onFocus : undefined}
      onMouseEnter={onMouseEnter}
      onMouseLeave={onMouseLeave}
    >
      <Rectangle x={x} y={y} width={width} height={height} fill={fillColor} />
      {isCompact && label !== name && <title>{name}</title>}
      {renderText(
        label,
        height / 2 + (showNumericLabels ? 0 : 4),
        isCompact ? 12 : 13,
      )}
      {showNumericLabels &&
        renderText(
          showPercentages && payload.percentageLabel
            ? payload.percentageLabel
            : format(payload.value, 'financial'),
          height / 2 + 13,
          11,
          0.5,
          privacyMode ? t('Redacted Script') : undefined,
        )}
    </Layer>
  );
}

type SankeyGraphProps = {
  style?: CSSProperties;
  data: SankeyData;
  maxNodesPerLayer?: number;
  showTooltip?: boolean;
  showPercentages?: boolean;
  enableMobileInspection?: boolean;
  onDrilldownClick?: (drilldowns: SankeyNodeDrilldown[]) => void;
};
export function SankeyGraph({
  style,
  data,
  maxNodesPerLayer,
  showTooltip = true,
  showPercentages = false,
  enableMobileInspection = false,
  onDrilldownClick,
}: SankeyGraphProps) {
  const privacyMode = usePrivacyMode();
  const { isNarrowWidth } = useResponsive();
  const format = useFormat();
  const inspectionModeActive = isNarrowWidth && enableMobileInspection;
  const [inspection, setInspection] = useState<
    (SankeyInspection & { data: SankeyData }) | null
  >(null);
  const focusedControlKey = useRef<string | undefined>(undefined);
  const viewTransactionsRef = useRef<HTMLButtonElement | null>(null);
  const closeInspectionRef = useRef<HTMLButtonElement | null>(null);
  const inspectionPanelHadFocus = useRef(false);
  const canViewInspectionTransactions = Boolean(
    onDrilldownClick && inspection?.drilldowns.length,
  );
  const [hovered, setHovered] = useState<
    { type: 'node'; key: string } | { type: 'link'; key: string } | null
  >(null);
  const [focusedLink, setFocusedLink] = useState<SankeyLinkPayload | null>(
    null,
  );

  useEffect(() => {
    setFocusedLink(null);
  }, [data]);

  useEffect(() => {
    if (
      !isNarrowWidth ||
      !enableMobileInspection ||
      inspection?.data !== data ||
      !inspection.focusOnOpen
    ) {
      return;
    }
    const firstAction = canViewInspectionTransactions
      ? viewTransactionsRef.current
      : closeInspectionRef.current;
    firstAction?.focus();
  }, [
    canViewInspectionTransactions,
    data,
    enableMobileInspection,
    inspection,
    isNarrowWidth,
  ]);

  function closeInspection() {
    const trigger = inspection?.trigger;
    const shouldRestoreFocus = inspectionPanelHadFocus.current;
    setInspection(null);
    inspectionPanelHadFocus.current = false;
    if (shouldRestoreFocus) {
      restoreFocusToChartControl(trigger, inspection?.triggerKey, viewportEl);
    }
  }

  // play the load animation once: wait until the card scrolls into view,
  // run the fade-in, then stay in 'done' so later data changes (filters,
  // date range) don't re-animate the chart in place. the viewport element
  // is tracked as state because AutoSizer renders it on a later tick, so a
  // useRef-based observer would attach before the element exists.
  const [viewportEl, setViewportEl] = useState<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!inspection || (inspectionModeActive && inspection.data === data)) {
      return;
    }

    const trigger = inspection.trigger;
    const triggerKey = inspection.triggerKey;
    const shouldRestoreFocus = inspectionPanelHadFocus.current;
    setInspection(null);
    inspectionPanelHadFocus.current = false;
    if (shouldRestoreFocus) {
      restoreFocusToChartControl(trigger, triggerKey, viewportEl);
    }
  }, [data, inspection, inspectionModeActive, viewportEl]);

  const [phase, setPhase] = useState<'waiting' | 'animating' | 'done'>(
    'waiting',
  );

  useEffect(() => {
    if (!viewportEl || phase !== 'waiting') return;
    const observer = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) {
        setPhase('animating');
        observer.disconnect();
      }
    });
    observer.observe(viewportEl);
    return () => observer.disconnect();
  }, [viewportEl, phase]);

  useEffect(() => {
    if (phase !== 'animating') return;
    // 0.3s duration + 0.3s max stagger, plus buffer
    const timer = setTimeout(() => setPhase('done'), 700);
    return () => clearTimeout(timer);
  }, [phase]);

  return (
    <Container style={style}>
      {(width, height) => {
        const contentHeight = Math.max(0, height - 35);
        const nodesForLayout = maxNodesPerLayer ?? data.nodes.length;
        const nodePadding =
          nodesForLayout > 1
            ? Math.min(23, contentHeight / (nodesForLayout - 1))
            : 23;

        return (
          <div
            ref={setViewportEl}
            tabIndex={-1}
            onFocusCapture={event => {
              const target = event.target;
              focusedControlKey.current =
                target instanceof Element
                  ? (target.getAttribute('data-sankey-control-key') ??
                    undefined)
                  : undefined;
            }}
            onBlurCapture={event => {
              const nextTarget = event.relatedTarget;
              if (
                nextTarget instanceof Node &&
                !event.currentTarget.contains(nextTarget)
              ) {
                focusedControlKey.current = undefined;
              }
            }}
            onKeyDownCapture={event => {
              if (event.key === 'Tab') {
                focusedControlKey.current = undefined;
              }
            }}
            style={{ width: '100%', height: '100%', position: 'relative' }}
          >
            <RestoreFocusOnResize
              width={width}
              height={height}
              viewport={viewportEl}
              focusedControlKey={focusedControlKey}
            />
            <ResponsiveContainer>
              <Sankey
                data={data}
                node={props => (
                  <SankeyNode
                    {...props}
                    containerWidth={width}
                    phase={phase}
                    showPercentages={showPercentages}
                    showNumericLabels={!inspectionModeActive}
                    isCompact={isNarrowWidth}
                    onDrilldownClick={onDrilldownClick}
                    onInspect={
                      isNarrowWidth && enableMobileInspection
                        ? item => setInspection({ ...item, data })
                        : undefined
                    }
                    onFocus={() => setPhase('done')}
                    onMouseEnter={() =>
                      setHovered({
                        type: 'node',
                        key: (props.payload as SankeyGraphNode).key,
                      })
                    }
                    onMouseLeave={() => setHovered(null)}
                  />
                )}
                link={props => {
                  const linkPayload = props.payload as SankeyLinkPayload;
                  return (
                    <SankeyLink
                      {...props}
                      containerWidth={width}
                      phase={phase}
                      isHovered={
                        hovered?.type === 'link' &&
                        hovered.key ===
                          linkKey(linkPayload.source, linkPayload.target)
                      }
                      onMouseEnter={() =>
                        setHovered({
                          type: 'link',
                          key: linkKey(linkPayload.source, linkPayload.target),
                        })
                      }
                      onMouseLeave={() => setHovered(null)}
                      onDrilldownClick={onDrilldownClick}
                      onInspect={
                        isNarrowWidth && enableMobileInspection
                          ? item => setInspection({ ...item, data })
                          : undefined
                      }
                      onFocus={item => {
                        setFocusedLink(item);
                        setPhase('done');
                      }}
                      onBlur={() => setFocusedLink(null)}
                    />
                  );
                }}
                sort={false}
                iterations={128}
                nodePadding={nodePadding}
                width={width}
                height={height}
                margin={{
                  left: 0,
                  right: 0,
                  top: 10,
                  bottom: 25,
                }}
              >
                {showTooltip && !inspectionModeActive && (
                  <Tooltip
                    content={({ active, payload }) => {
                      if (!active || !payload?.length) return null;
                      const value = payload[0].value ?? 0;
                      const name = payload[0].name ?? '';
                      // Looked up by stable key (not array index) so a data
                      // refresh that reorders nodes/links while the pointer
                      // stays put can't make this resolve to the wrong one.
                      const tooltipInfo =
                        hovered?.type === 'link'
                          ? (
                              data.links.find(link => {
                                const { source, target } = link as {
                                  source: number;
                                  target: number;
                                };
                                const sourceNode = data.nodes[source] as
                                  | SankeyGraphNode
                                  | undefined;
                                const targetNode = data.nodes[target] as
                                  | SankeyGraphNode
                                  | undefined;
                                return (
                                  sourceNode &&
                                  targetNode &&
                                  linkKey(sourceNode, targetNode) ===
                                    hovered.key
                                );
                              }) as
                                | {
                                    tooltipInfo?: Array<{
                                      name: string;
                                      value: number;
                                    }>;
                                  }
                                | undefined
                            )?.tooltipInfo
                          : undefined;
                      // `data` is typed as the generic recharts SankeyData, so
                      // the extra fields convertToSankeyData attaches (same as
                      // the links cast above) aren't visible without this cast.
                      const hoveredNode =
                        hovered?.type === 'node'
                          ? (data.nodes.find(
                              node =>
                                (node as SankeyGraphNode).key === hovered.key,
                            ) as SankeyGraphNode | undefined)
                          : undefined;
                      const showInOutNet =
                        hoveredNode?.inflow !== undefined &&
                        hoveredNode?.outflow !== undefined;
                      const redactedFont = privacyMode
                        ? t('Redacted Script')
                        : undefined;

                      return (
                        <div
                          className={css({
                            zIndex: 1000,
                            pointerEvents: 'none',
                            borderRadius: 2,
                            // oxlint-disable-next-line actual/no-color-literals
                            boxShadow: '0 1px 6px rgba(0, 0, 0, .20)',
                            backgroundColor: theme.menuBackground,
                            color: theme.menuItemText,
                            padding: 10,
                          })}
                        >
                          <div>
                            {name && (
                              <div style={{ marginBottom: 10 }}>
                                <strong>{name}</strong>
                              </div>
                            )}
                            <div style={{ lineHeight: 1.4 }}>
                              {showInOutNet && hoveredNode ? (
                                renderAccountTotals(
                                  hoveredNode.inflow ?? 0,
                                  hoveredNode.outflow ?? 0,
                                  format,
                                  redactedFont,
                                )
                              ) : tooltipInfo && tooltipInfo.length > 0 ? (
                                <>
                                  {tooltipInfo.map(item => (
                                    <AlignedText
                                      key={item.name}
                                      left={item.name}
                                      right={
                                        <FinancialText
                                          style={{ fontFamily: redactedFont }}
                                        >
                                          {format(item.value, 'financial')}
                                        </FinancialText>
                                      }
                                    />
                                  ))}
                                  <AlignedText
                                    left={t('Total')}
                                    right={
                                      <FinancialText
                                        style={{ fontFamily: redactedFont }}
                                      >
                                        {format(value, 'financial')}
                                      </FinancialText>
                                    }
                                    style={{ fontWeight: 600 }}
                                  />
                                </>
                              ) : (
                                <FinancialText
                                  style={{ fontFamily: redactedFont }}
                                >
                                  {format(value, 'financial')}
                                </FinancialText>
                              )}
                            </div>
                          </div>
                        </div>
                      );
                    }}
                    isAnimationActive={false}
                  />
                )}
              </Sankey>
            </ResponsiveContainer>
            {/* Recharts hides its tooltip without a pointer payload. */}
            {showTooltip &&
              focusedLink &&
              !hovered &&
              !inspectionModeActive && (
                <output
                  style={{
                    position: 'absolute',
                    top: 0,
                    left: '50%',
                    transform: 'translateX(-50%)',
                    backgroundColor: theme.menuBackground,
                    color: theme.menuItemText,
                    pointerEvents: 'none',
                    padding: 8,
                    borderRadius: 4,
                  }}
                >
                  {focusedLink.source.name} → {focusedLink.target.name}{' '}
                  <FinancialText
                    style={{
                      fontFamily: privacyMode
                        ? t('Redacted Script')
                        : undefined,
                    }}
                  >
                    {format(focusedLink.value, 'financial')}
                  </FinancialText>
                </output>
              )}
            {isNarrowWidth &&
              enableMobileInspection &&
              inspection?.data === data && (
                <div
                  aria-live="polite"
                  onFocusCapture={() => {
                    inspectionPanelHadFocus.current = true;
                  }}
                  onBlurCapture={event => {
                    const nextTarget = event.relatedTarget;
                    if (
                      event.currentTarget.isConnected &&
                      !(
                        nextTarget instanceof Node &&
                        event.currentTarget.contains(nextTarget)
                      )
                    ) {
                      inspectionPanelHadFocus.current = false;
                    }
                  }}
                  style={{
                    position: 'fixed',
                    boxSizing: 'border-box',
                    maxHeight:
                      'calc(100dvh - env(safe-area-inset-top, 0px) - env(safe-area-inset-bottom, 0px) - 16px)',
                    overflowY: 'auto',
                    left: 8,
                    right: 8,
                    bottom: 'calc(env(safe-area-inset-bottom, 0px) + 8px)',
                    zIndex: 1000,
                    padding: 12,
                    border: `1px solid ${theme.menuBorder}`,
                    borderRadius: 4,
                    backgroundColor: theme.menuBackground,
                    color: theme.menuItemText,
                  }}
                >
                  <div style={{ fontWeight: 600, overflowWrap: 'anywhere' }}>
                    {inspection.name}
                  </div>
                  <div style={{ marginTop: 4 }}>
                    {inspection.inflow !== undefined &&
                    inspection.outflow !== undefined ? (
                      renderAccountTotals(
                        inspection.inflow,
                        inspection.outflow,
                        format,
                        privacyMode ? t('Redacted Script') : undefined,
                      )
                    ) : inspection.breakdown &&
                      inspection.breakdown.length > 0 ? (
                      <>
                        {inspection.breakdown.map(item => (
                          <AlignedText
                            key={item.name}
                            left={item.name}
                            right={
                              <FinancialText
                                style={{
                                  fontFamily: privacyMode
                                    ? t('Redacted Script')
                                    : undefined,
                                }}
                              >
                                {format(item.value, 'financial')}
                              </FinancialText>
                            }
                          />
                        ))}
                        <AlignedText
                          left={t('Total')}
                          right={
                            <FinancialText
                              style={{
                                fontFamily: privacyMode
                                  ? t('Redacted Script')
                                  : undefined,
                              }}
                            >
                              {format(inspection.value, 'financial')}
                            </FinancialText>
                          }
                          style={{ fontWeight: 600 }}
                        />
                      </>
                    ) : (
                      <FinancialText
                        style={{
                          fontFamily: privacyMode
                            ? t('Redacted Script')
                            : undefined,
                        }}
                      >
                        {format(inspection.value, 'financial')}
                      </FinancialText>
                    )}
                  </div>
                  <div style={{ display: 'flex', gap: 8, marginTop: 8 }}>
                    {onDrilldownClick && inspection.drilldowns.length > 0 && (
                      <Button
                        ref={viewTransactionsRef}
                        variant="primary"
                        style={{ minHeight: 40 }}
                        onPress={() => onDrilldownClick(inspection.drilldowns)}
                      >
                        <Trans>View transactions</Trans>
                      </Button>
                    )}
                    <Button
                      ref={closeInspectionRef}
                      style={{ minHeight: 40 }}
                      onPress={closeInspection}
                    >
                      <Trans>Close</Trans>
                    </Button>
                  </div>
                </div>
              )}
          </div>
        );
      }}
    </Container>
  );
}

function renderAccountTotals(
  inflow: number,
  outflow: number,
  format: UseFormatResult,
  redactedFont?: string,
) {
  return (
    <>
      <AlignedText
        left={t('In')}
        right={
          <FinancialText
            style={{
              color: theme.reportsNumberPositive,
              fontFamily: redactedFont,
            }}
          >
            {format(inflow, 'financial')}
          </FinancialText>
        }
      />
      <AlignedText
        left={t('Out')}
        right={
          <FinancialText
            style={{
              color: theme.reportsNumberNegative,
              fontFamily: redactedFont,
            }}
          >
            {format(-outflow, 'financial')}
          </FinancialText>
        }
      />
      <AlignedText
        left={t('Net')}
        right={
          <FinancialText style={{ fontFamily: redactedFont }}>
            {format(inflow - outflow, 'financial')}
          </FinancialText>
        }
        style={{ fontWeight: 600 }}
      />
    </>
  );
}
