import type { Data, PlotDatum } from "plotly.js";

import type { EnsembleMember, MemberReadout } from "@framework/LinkedSelection";
import { RegularEnsembleIdent } from "@framework/RegularEnsembleIdent";
import { timestampUtcMsToCompactIsoString } from "@framework/utils/timestampUtils";
import { getVolumeDefinition } from "@modules/_shared/InplaceVolumes/volumeStringUtils";
import { formatNumber } from "@modules/_shared/utils/numberFormatting";

type MemberMeta =
    | (EnsembleMember & { vector?: string; unit?: string; description?: string })
    | { members: readonly EnsembleMember[]; result?: string; context?: string };

function sameMember(a: EnsembleMember, b: EnsembleMember | null) {
    return a.ensemble === b?.ensemble && a.realization === b.realization;
}

export function memberAtPoint(
    point: Pick<PlotDatum, "data" | "pointNumber" | "customdata" | "x">,
): EnsembleMember | null {
    const meta: MemberMeta | undefined = point.data.meta;
    if (!meta) return null;
    if ("realization" in meta) return { ensemble: meta.ensemble, realization: meta.realization };
    // Histograms, density curves and box summaries do not identify individual samples.
    if (point.data.type === "histogram" || !Number.isInteger(point.pointNumber) || "hoverOnBox" in point) return null;
    if (point.data.type === "violin" && (!point.data.points || point.x !== point.data.x?.[point.pointNumber]))
        return null;
    const member = meta.members[point.pointNumber];
    return member && point.customdata === member.realization ? member : null;
}

function memberLabel(member: EnsembleMember) {
    const name = RegularEnsembleIdent.isValidEnsembleIdentString(member.ensemble)
        ? RegularEnsembleIdent.fromString(member.ensemble).getEnsembleName()
        : member.ensemble;
    return `${name} R${member.realization}`;
}

function subplotAxis(trace: Data) {
    return ("xaxis" in trace && trace.xaxis) || "x1";
}

function formatReadout(value: number, unit?: string) {
    return formatNumber(value, { unitSystem: "si", useSubUnitPrefixes: false, numSignificantDigits: 4, unit });
}

export function indicateMembers(
    data: Data[],
    selected: readonly EnsembleMember[],
    hovered: EnsembleMember | null,
    source = "",
    activeTime?: number | null,
    hoverTime?: number | null,
    focus: readonly MemberReadout[] = [],
) {
    const overlays: Data[] = [];
    const hoverCurves: Data[] = [];
    const focusedAxes = new Set<string>();
    const readouts: MemberReadout[] = [];
    if (!selected.length && !hovered) return { data, readouts, hoverCurves };
    const state = (member: EnsembleMember) => {
        if (selected.some((item) => sameMember(item, member))) return "selected";
        return sameMember(member, hovered) ? "hovered" : null;
    };
    for (const trace of data) {
        const meta: MemberMeta | undefined = trace.meta;
        if (!meta) continue;
        const axis = subplotAxis(trace);
        if ("realization" in meta) {
            const indication = state(meta);
            if (!indication || (trace.type !== "scatter" && trace.type !== "scattergl")) continue;
            if (meta.vector && Array.isArray(trace.x)) {
                const member = { ensemble: meta.ensemble, realization: meta.realization };
                const times = new Set([activeTime, hoverTime]);
                for (const time of times) {
                    if (time == null) continue;
                    const index = trace.x.findIndex((x) => x === time);
                    const value = trace.y?.[index];
                    readouts.push({
                        group: "Simulation Time Series",
                        description: meta.description,
                        unit: meta.unit,
                        source,
                        member,
                        quantity: meta.vector,
                        context: `${time === activeTime ? "Active" : "Hover"} · ${timestampUtcMsToCompactIsoString(time)}`,
                        value:
                            typeof value === "number" && Number.isFinite(value)
                                ? formatReadout(value, meta.unit)
                                : "No sample",
                    });
                }
                if (activeTime == null && hoverTime == null) {
                    readouts.push({
                        group: "Simulation Time Series",
                        description: meta.description,
                        unit: meta.unit,
                        source,
                        member,
                        quantity: meta.vector,
                        context: "Time series",
                        value: "Hover a date",
                    });
                }
            }
            const overlay = {
                ...trace,
                uid: `linked-${trace.uid}`,
                mode: "lines" as const,
                showlegend: false,
                hoverinfo: "skip" as const,
                hovertemplate: undefined,
            };
            const inspected = focus.some((row) => row.quantity === meta.vector && sameMember(row.member, meta));
            overlay.line = {
                ...trace.line,
                width: inspected ? 5 : 3,
                dash: indication === "selected" ? "solid" : "dash",
            };
            if (indication === "selected") {
                focusedAxes.add(axis);
                const halo = { ...overlay, uid: `halo-${trace.uid}` };
                halo.line = { ...overlay.line, width: 6, color: "white" };
                overlays.push(halo);
            }
            if (trace.type === "scattergl" && indication === "hovered") {
                hoverCurves.push(overlay);
            } else {
                overlays.push(overlay);
            }
            continue;
        }
        if (trace.type !== "histogram" && trace.type !== "violin" && trace.type !== "box") continue;
        meta.members.forEach((member, index) => {
            const value = trace.x?.[index];
            if (typeof value !== "number" || !Number.isFinite(value)) return;
            const indication = state(member);
            if (!indication) return;
            const unit = meta.result ? getVolumeDefinition(meta.result)?.unit : undefined;
            const formatted = formatReadout(value, unit);
            // Midrank in the displayed distribution, ignoring missing samples.
            let rank = 0;
            let count = 0;
            for (const sample of trace.x ?? []) {
                if (typeof sample !== "number" || !Number.isFinite(sample)) continue;
                count++;
                rank += sample < value ? 1 : sample === value ? 0.5 : 0;
            }
            const percentile = (100 * rank) / count;
            if (meta.result) {
                const row: MemberReadout = {
                    group: "Inplace Volumes",
                    unit,
                    source,
                    member,
                    quantity: meta.result,
                    context: meta.context ?? "",
                    value: formatted,
                };
                readouts.push({ ...row, percentile });
            }
            const color = typeof trace.marker?.color === "string" ? trace.marker.color : "#252525";
            const symbol = trace.type === "histogram" ? "triangle-up" : "diamond";
            overlays.push({
                type: "scatter",
                mode: "markers",
                x: [value],
                y: [trace.type === "box" ? (trace.name ?? "") : trace.type === "histogram" ? -2 : 0],
                xaxis: trace.xaxis,
                yaxis: trace.yaxis,
                legendgroup: trace.legendgroup,
                marker: {
                    color,
                    size: focus.some(
                        (row) =>
                            row.quantity === meta.result &&
                            row.context === (meta.context ?? "") &&
                            sameMember(row.member, member),
                    )
                        ? 21
                        : 14,
                    symbol: indication === "selected" ? symbol : `${symbol}-open`,
                    line: {
                        color: indication === "selected" ? "#252525" : color,
                        width: indication === "selected" ? 1 : 2,
                    },
                },
                showlegend: false,
                meta: member,
                hoverinfo: indication === "selected" ? "all" : "skip",
                hovertemplate:
                    indication === "selected"
                        ? `<b>${memberLabel(member)}</b><br>${meta.result ?? "Value"}: ${formatted}<br>Percentile ${percentile.toFixed(1)}<extra></extra>`
                        : undefined,
            });
        });
    }
    const traces = data.map((trace) => {
        const meta: MemberMeta | undefined = trace.meta;
        return meta && "realization" in meta && focusedAxes.has(subplotAxis(trace))
            ? { ...trace, opacity: 0.25 }
            : trace;
    });
    return { data: [...traces, ...overlays], readouts, hoverCurves };
}
