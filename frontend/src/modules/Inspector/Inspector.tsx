import React from "react";

import type { EnsembleSet } from "@framework/EnsembleSet";
import { HoverTopic, useHoverValue } from "@framework/HoverService";
import { type EnsembleMember, type MemberReadout, usePublishSelection, useSelection } from "@framework/LinkedSelection";
import { getEnsembleIdentFromString } from "@framework/utils/ensembleIdentUtils";
import type { MemberLinks } from "@modules/_shared/components/LinkedMemberPlot";
import { makeDistinguishableEnsembleDisplayName } from "@modules/_shared/ensembleNameUtils";

function memberKey(member: EnsembleMember) {
    return `${member.ensemble}:${member.realization}`;
}

type ComparisonRow = {
    quantity: string;
    description?: string;
    context: string;
    cells: Map<string, MemberReadout[]>;
};

type Focus = { row?: string; column?: string };

function rowKey(row: MemberReadout) {
    return JSON.stringify([row.group, row.quantity, row.unit, row.context]);
}

function ReadoutGroup({
    group,
    rows,
    columns,
    focus,
}: {
    group: "Inplace Volumes" | "Simulation Time Series" | "Sources and filters";
    rows: readonly MemberReadout[];
    columns: string[];
    focus: (target: Focus | null) => void;
}) {
    const details = group === "Sources and filters";
    const [expanded, setExpanded] = React.useState(!details);
    const comparison = new Map<string, ComparisonRow>();
    for (const row of rows) {
        const column = memberKey(row.member);
        if (!columns.includes(column)) continue;
        if (!details && row.group !== group) continue;
        const key = rowKey(row);
        let entry = comparison.get(key);
        if (!entry) {
            entry = { quantity: row.quantity, description: row.description, context: row.context, cells: new Map() };
            comparison.set(key, entry);
        }
        const cell = entry.cells.get(column) ?? [];
        cell.push(row);
        entry.cells.set(column, cell);
    }
    if (!comparison.size) return null;
    return (
        <tbody>
            {details && (
                <tr className="text-neutral-subtle text-xs">
                    <th scope="rowgroup" colSpan={columns.length + 1} className="text-left">
                        <button
                            type="button"
                            aria-expanded={expanded}
                            className="px-xs py-3xs sticky left-0 cursor-pointer font-medium"
                            onClick={() => setExpanded(!expanded)}
                        >
                            <span aria-hidden>{expanded ? "▾" : "▸"} </span>
                            {group}
                        </button>
                    </th>
                </tr>
            )}
            {expanded &&
                [...comparison].map(([key, row]) => (
                    <tr key={key}>
                        <th
                            scope="row"
                            onPointerEnter={() => focus({ row: key })}
                            onPointerLeave={() => focus(null)}
                            className="bg-surface hover:bg-neutral-canvas border-neutral-subtle px-xs py-4xs sticky left-0 border-b text-left font-medium"
                            title={row.description}
                        >
                            {row.quantity}
                            {details && row.description && row.description !== row.quantity && (
                                <div className="text-neutral-subtle text-xs font-normal">{row.description}</div>
                            )}
                            {row.context &&
                                (details ||
                                    group === "Simulation Time Series" ||
                                    [...comparison.values()].some(
                                        (other) => other !== row && other.quantity === row.quantity,
                                    )) && (
                                    <span
                                        className="text-neutral-subtle ml-2xs text-xs font-normal break-words"
                                        title={row.context}
                                    >
                                        {row.context}
                                    </span>
                                )}
                        </th>
                        {columns.map((column) => (
                            <td
                                key={column}
                                onPointerEnter={() => focus({ row: key, column })}
                                onPointerLeave={() => focus(null)}
                                className="border-neutral-subtle hover:bg-neutral-canvas px-xs py-4xs border-b text-right tabular-nums"
                            >
                                {row.cells.get(column)?.map((item) => (
                                    <div
                                        className={details ? "text-neutral-subtle text-xs break-words" : "font-medium"}
                                        key={JSON.stringify([item.source, item.provider, item.value, item.percentile])}
                                        title={`${item.group} · ${item.quantity} · ${item.context}`}
                                    >
                                        {details && item.group !== "2D Viewer" ? item.group : item.value}
                                        {!details && item.percentile !== undefined && (
                                            <span
                                                className="text-neutral-subtle ml-2xs inline-block text-xs font-normal"
                                                title="Ascending percentile in the displayed distribution"
                                            >
                                                <span className="sr-only">Percentile </span>(
                                                {item.percentile.toFixed(1)}%)
                                            </span>
                                        )}
                                    </div>
                                )) ?? "—"}
                            </td>
                        ))}
                    </tr>
                ))}
        </tbody>
    );
}

export function Inspector({
    selections,
    hoverService,
    moduleInstanceId,
    ensembleSet,
}: MemberLinks & { ensembleSet: EnsembleSet }) {
    const selected = useSelection(selections.members);
    const locked = React.useSyncExternalStore(hoverService.subscribeToLock, hoverService.isInspectionLocked);
    const rows = useSelection(selections.readouts);
    const hovered = useHoverValue(HoverTopic.ENSEMBLE_MEMBER, hoverService, moduleInstanceId);
    const preview = hovered && !selected.some((member) => memberKey(member) === memberKey(hovered)) ? hovered : null;
    const members = [...selected, preview];
    const columns = members.map((member) => (member ? memberKey(member) : "preview"));
    const [focus, setFocus] = React.useState<Focus | null>(null);
    usePublishSelection(
        selections.inspectorFocus,
        moduleInstanceId,
        focus
            ? rows.filter(
                  (row) =>
                      columns.includes(memberKey(row.member)) &&
                      (!focus.row || focus.row === rowKey(row)) &&
                      (!focus.column || focus.column === memberKey(row.member)),
              )
            : [],
    );
    if (!selected.length && !preview)
        return (
            <p className="p-sm">
                Show a realization map or hover a realization in a linked plot to inspect its values.
            </p>
        );
    return (
        <div
            className="text-body-sm h-full [scrollbar-gutter:stable] overflow-auto"
            onPointerLeave={() => setFocus(null)}
        >
            <table
                className="w-full table-fixed border-separate border-spacing-0"
                style={{ minWidth: `${(columns.length + 1) * 8}rem`, maxWidth: `${(columns.length + 1) * 14}rem` }}
                aria-label="Realization comparison"
            >
                <thead>
                    <tr className="bg-neutral-canvas">
                        <th scope="col" className="bg-neutral-canvas px-xs py-3xs sticky top-0 left-0 z-20 text-left">
                            Realization
                            <div className="text-xs font-normal">{locked ? "Release Ctrl" : "Hold Ctrl to lock"}</div>
                        </th>
                        {members.map((member, index) => {
                            const ident = member && getEnsembleIdentFromString(member.ensemble);
                            const ensemble = ident && ensembleSet.findEnsemble(ident);
                            const name = ident
                                ? makeDistinguishableEnsembleDisplayName(ident, ensembleSet.getEnsembleArray())
                                : member?.ensemble;
                            return (
                                <th
                                    key={index < selected.length ? columns[index] : "hover"}
                                    scope="col"
                                    onPointerEnter={() => setFocus({ column: columns[index] })}
                                    onPointerLeave={() => setFocus(null)}
                                    className="bg-neutral-canvas px-xs py-3xs sticky top-0 z-10 text-right whitespace-nowrap"
                                >
                                    <div className="gap-2xs flex items-center justify-end">
                                        {member ? (
                                            <>
                                                <span
                                                    className="h-2 w-2 shrink-0 rounded-full border"
                                                    style={{ backgroundColor: ensemble?.getColor() }}
                                                />
                                                <span className="truncate text-xs font-medium" title={name}>
                                                    {name}
                                                </span>
                                                <strong>R{member.realization}</strong>
                                            </>
                                        ) : (
                                            "—"
                                        )}
                                    </div>
                                    <div className="text-neutral-subtle text-xs font-normal">
                                        {index < selected.length ? "Displayed" : locked ? "Locked" : "Hovered"}
                                    </div>
                                </th>
                            );
                        })}
                    </tr>
                </thead>
                {(["Inplace Volumes", "Simulation Time Series", "Sources and filters"] as const).map((group) => (
                    <ReadoutGroup key={group} group={group} rows={rows} columns={columns} focus={setFocus} />
                ))}
            </table>
            {!rows.some((row) => columns.includes(memberKey(row.member))) && (
                <p className="p-xs">No matching values in the linked plots.</p>
            )}
        </div>
    );
}
