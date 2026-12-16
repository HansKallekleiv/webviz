import type { Data } from "plotly.js";

import { timestampUtcMsToCompactIsoString } from "@framework/utils/timestampUtils";

// Use the same rendered axis geometry as the RFT depth overlay, including zoom and pan.
type Axis = { _offset: number; _length: number; d2p: (value: number) => number };
type GraphDiv = HTMLElement & {
    _fullLayout?: Record<string, Axis | undefined>;
    data?: Data[];
};

function curvePath(trace: Data, xAxis: Axis, yAxis: Axis) {
    if (trace.type !== "scattergl" || !trace.x || !trace.y) return "";
    let path = "";
    let move = true;
    for (let i = 0; i < trace.x.length; i++) {
        const x = trace.x[i];
        const y = trace.y[i];
        if (typeof x !== "number" || typeof y !== "number" || !Number.isFinite(x) || !Number.isFinite(y)) {
            move = true;
            continue;
        }
        const px = xAxis.d2p(x);
        const py = yAxis.d2p(y);
        if (!Number.isFinite(px) || !Number.isFinite(py)) {
            move = true;
            continue;
        }
        if (move) path += `M${px},${py}`;
        else if (trace.line?.shape === "hv") path += `H${px}V${py}`;
        else if (trace.line?.shape === "vh") path += `V${py}H${px}`;
        else path += `L${px},${py}`;
        move = false;
    }
    return path;
}

export function TimeSeriesHoverOverlay({
    graphDiv,
    curves,
    time,
    external,
    showBadge,
}: {
    graphDiv: GraphDiv;
    curves: Data[];
    time?: number | null;
    external: boolean;
    showBadge: boolean;
}) {
    const axes = graphDiv._fullLayout;
    if (!axes || (!curves.length && time == null)) return null;
    const color = external ? "rgba(220, 38, 38, 0.9)" : "rgba(107, 114, 128, 0.8)";
    const date = time == null ? "" : timestampUtcMsToCompactIsoString(time);
    return (
        <div aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden">
            {Object.keys(axes)
                .filter((key) => /^xaxis\d*$/.test(key))
                .map((key) => {
                    const suffix = key.slice(5);
                    const x = axes[key];
                    const y = axes[`yaxis${suffix}`];
                    if (!x || !y) return null;
                    const px = time == null ? null : x.d2p(time);
                    const inRange = px !== null && px >= 0 && px <= x._length;
                    return (
                        <div
                            key={key}
                            className="absolute"
                            style={{ left: x._offset, top: y._offset, width: x._length, height: y._length }}
                        >
                            <svg className="absolute inset-0 h-full w-full overflow-hidden">
                                {curves.map((trace) => {
                                    if (
                                        trace.type !== "scattergl" ||
                                        (trace.xaxis || "x").replace(/^x1$/, "x") !== `x${suffix}`
                                    )
                                        return null;
                                    const original = graphDiv.data?.find((item) => `linked-${item.uid}` === trace.uid);
                                    if (original?.visible === "legendonly" || original?.visible === false) return null;
                                    return (
                                        <path
                                            key={trace.uid}
                                            d={curvePath(trace, x, y)}
                                            fill="none"
                                            stroke={String(trace.line?.color ?? "currentColor")}
                                            strokeWidth={trace.line?.width}
                                            strokeDasharray="9 6"
                                        />
                                    );
                                })}
                                {inRange && (
                                    <line x1={px} x2={px} y1={0} y2={y._length} stroke={color} strokeDasharray="3 3" />
                                )}
                            </svg>
                            {inRange && showBadge && (
                                <span
                                    className="px-2xs absolute top-full -translate-x-1/2 -translate-y-1/2 rounded border text-xs whitespace-nowrap"
                                    style={{
                                        left: `clamp(${date.length / 2 + 1}ch, ${px}px, 100% - ${date.length / 2 + 1}ch)`,
                                        backgroundColor: external ? "white" : color,
                                        color: external ? color : "white",
                                        borderColor: color,
                                    }}
                                >
                                    {date}
                                </span>
                            )}
                        </div>
                    );
                })}
        </div>
    );
}
