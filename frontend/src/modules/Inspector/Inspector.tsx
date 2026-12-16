import React from "react";

import type { EnsembleSet } from "@framework/EnsembleSet";
import { HoverTopic, useHoverValue } from "@framework/HoverService";
import { type EnsembleMember, type MemberReadout, usePublishSelection, useSelection } from "@framework/LinkedSelection";
import { getEnsembleIdentFromString } from "@framework/utils/ensembleIdentUtils";
import type { MemberLinks } from "@modules/_shared/components/LinkedMemberPlot";
import { makeDistinguishableEnsembleDisplayName } from "@modules/_shared/ensembleNameUtils";
import { BASE_AND_LARGER_SI_PREFIXES, formatNumber } from "@modules/_shared/utils/numberFormatting";

function memberKey(member: EnsembleMember) {
    return `${member.ensemble}:${member.realization}`;
}

function columnKey(item: MemberReadout) {
    return JSON.stringify([
        item.group,
        item.quantity,
        item.unit,
        item.timeRole,
        item.timeRole === "Hover" ? null : item.context,
    ]);
}

type Column = {
    key: string;
    sample: MemberReadout;
    cells: Map<string, MemberReadout[]>;
    factor: number;
    unit: string;
};

function makeGroups(items: readonly MemberReadout[], selected: Set<string>, details: boolean) {
    const groups = new Map<string, Map<string, Column>>();
    const scales = new Map<string, { priority: number; magnitude: number }>();
    const scaleKey = (item: MemberReadout) => JSON.stringify([item.group, item.quantity, item.unit]);
    for (const item of items) {
        if (!details && item.detailsOnly) continue;
        const groupKey = JSON.stringify([item.group, item.timeRole, item.timeRole === "Active" ? item.context : null]);
        let group = groups.get(groupKey);
        if (!group) {
            group = new Map();
            groups.set(groupKey, group);
        }
        const key = columnKey(item);
        let column = group.get(key);
        if (!column) {
            column = { key, sample: item, cells: new Map(), factor: 1, unit: item.unit ?? "" };
            group.set(key, column);
        }
        const member = memberKey(item.member);
        const cell = column.cells.get(member) ?? [];
        cell.push(item);
        column.cells.set(member, cell);
        if (typeof item.value !== "number" || !item.unit) continue;
        // A transient member or date must not change the scale of displayed values.
        const priority = (selected.has(member) ? 2 : 0) + (item.timeRole === "Hover" ? 0 : 1);
        const previous = scales.get(scaleKey(item));
        const magnitude = Math.abs(item.value);
        if (
            !previous ||
            priority > previous.priority ||
            (priority === previous.priority && magnitude > previous.magnitude)
        ) {
            scales.set(scaleKey(item), { priority, magnitude });
        }
    }
    return [...groups]
        .map(([key, group]) => {
            const columns = [...group.values()];
            for (const column of columns) {
                const scale = scales.get(scaleKey(column.sample));
                const prefix = scale && BASE_AND_LARGER_SI_PREFIXES.find(([factor]) => scale.magnitude >= factor);
                if (prefix) {
                    column.factor = prefix[0];
                    column.unit = prefix[1] + column.unit;
                }
            }
            const sample = columns[0].sample;
            const order = sample.detailsOnly
                ? 3
                : sample.timeRole === "Hover"
                  ? 2
                  : sample.timeRole === "Active"
                    ? 1
                    : 0;
            return { key, label: sample.heading, columns, order };
        })
        .sort((a, b) => a.order - b.order);
}

type Focus = { member?: string; column?: string };

export function Inspector({
    selections,
    hoverService,
    moduleInstanceId,
    ensembleSet,
}: MemberLinks & { ensembleSet: EnsembleSet }) {
    const selected = useSelection(selections.members);
    const selectedKeys = new Set(selected.map(memberKey));
    const locked = React.useSyncExternalStore(hoverService.subscribeToLock, hoverService.isInspectionLocked);
    const hovered = useHoverValue(HoverTopic.ENSEMBLE_MEMBER, hoverService, moduleInstanceId);
    const preview = hovered && !selectedKeys.has(memberKey(hovered)) ? hovered : null;
    const items = useSelection(selections.readouts).filter(
        (item) =>
            selectedKeys.has(memberKey(item.member)) || (preview && memberKey(item.member) === memberKey(preview)),
    );
    const [details, setDetails] = React.useState(false);
    const [focus, setFocus] = React.useState<Focus | null>(null);
    const [width, setWidth] = React.useState(192);
    const dragRef = React.useRef<number | null>(null);
    const resize = (next: number) => setWidth(Math.max(112, Math.min(480, next)));
    usePublishSelection(
        selections.inspectorFocus,
        moduleInstanceId,
        focus
            ? items.filter(
                  (item) =>
                      (!focus.member || focus.member === memberKey(item.member)) &&
                      (!focus.column || focus.column === columnKey(item)),
              )
            : [],
    );
    if (!selected.length && !preview)
        return (
            <p className="p-sm">
                Show a realization map or hover a realization in a linked plot to inspect its values.
            </p>
        );
    const groups = makeGroups(items, selectedKeys, details);
    const columns = groups.flatMap((group) => group.columns);

    function renderRow(member: EnsembleMember | null, isPreview: boolean) {
        const id = member ? memberKey(member) : "empty";
        const ident = member && getEnsembleIdentFromString(member.ensemble);
        const name = ident
            ? makeDistinguishableEnsembleDisplayName(ident, ensembleSet.getEnsembleArray())
            : member?.ensemble;
        const color = ident ? ensembleSet.findEnsemble(ident)?.getColor() : undefined;
        const background = isPreview ? "bg-neutral-canvas" : "bg-surface";
        const highlight = () => setFocus({ member: id });
        return (
            <tr
                key={isPreview ? "preview" : id}
                onPointerLeave={() => setFocus(null)}
                className={`${background} group`}
            >
                <th
                    scope="row"
                    className={`px-xs py-3xs group-hover:bg-neutral-subtle sticky left-0 z-10 text-left font-medium ${background}`}
                    onPointerEnter={highlight}
                >
                    <div className="gap-2xs flex items-center">
                        {isPreview && (
                            <span className="text-neutral-subtle text-xs">{locked ? "Locked" : "Hovered"}</span>
                        )}
                        {member && (
                            <span className="size-2 shrink-0 rounded-full border" style={{ backgroundColor: color }} />
                        )}
                        <span className="truncate" title={name}>
                            {name ?? "—"}
                        </span>
                    </div>
                </th>
                <td
                    className={`px-xs group-hover:bg-neutral-subtle sticky z-10 text-right font-semibold ${background}`}
                    style={{ left: width }}
                    onPointerEnter={highlight}
                >
                    {member ? `R${member.realization}` : "—"}
                </td>
                {columns.map((column) => (
                    <td
                        key={column.key}
                        className="px-xs py-3xs group-hover:bg-neutral-subtle hover:bg-neutral-canvas text-right"
                        onPointerEnter={() => setFocus({ member: id, column: column.key })}
                    >
                        {column.cells.get(id)?.map((item) => (
                            <div
                                key={JSON.stringify([item.source, item.provider, item.value, item.percentile])}
                                className="truncate"
                                title={`${item.group} · ${item.quantity} · ${item.context} · ${item.value} ${item.unit ?? ""}`}
                            >
                                {typeof item.value === "number"
                                    ? formatNumber(item.value / column.factor, { numSignificantDigits: 4 })
                                    : item.value}
                                {item.percentile !== undefined && (
                                    <span
                                        className="ml-2xs text-neutral-subtle text-xs"
                                        title="Ascending percentile in the displayed distribution"
                                    >
                                        <span className="sr-only">Percentile </span>({item.percentile.toFixed(1)}%)
                                    </span>
                                )}
                            </div>
                        )) ?? "—"}
                    </td>
                ))}
            </tr>
        );
    }

    return (
        <div className="text-body-sm h-full overflow-auto tabular-nums" onPointerLeave={() => setFocus(null)}>
            <table
                className="table-fixed border-separate"
                style={{ borderSpacing: 0, width: width + 64 + columns.length * 144 }}
                aria-label="Realization comparison"
            >
                <colgroup>
                    <col style={{ width }} />
                    <col style={{ width: 64 }} />
                    {columns.map((column) => (
                        <col key={column.key} style={{ width: 144 }} />
                    ))}
                </colgroup>
                <thead className="bg-neutral-canvas sticky top-0 z-30">
                    <tr>
                        <th scope="col" rowSpan={2} className="bg-neutral-canvas px-xs sticky left-0 text-left">
                            Ensemble
                            <button
                                type="button"
                                aria-expanded={details}
                                className="text-neutral-subtle block cursor-pointer text-xs font-normal"
                                onClick={() => setDetails(!details)}
                            >
                                <span aria-hidden>{details ? "▾" : "▸"} </span>Sources and filters
                            </button>
                            <div
                                role="separator"
                                aria-label="Resize ensemble column"
                                aria-orientation="vertical"
                                aria-valuemin={112}
                                aria-valuemax={480}
                                aria-valuenow={width}
                                tabIndex={0}
                                className="border-neutral-subtle hover:bg-accent-strong focus-visible:bg-accent-strong absolute inset-y-0 right-0 w-1 cursor-col-resize touch-none border-r"
                                onPointerDown={(e) => {
                                    if (e.button !== 0 || !e.isPrimary) return;
                                    dragRef.current = e.clientX - width;
                                    e.currentTarget.setPointerCapture(e.pointerId);
                                }}
                                onPointerMove={(e) => {
                                    if (dragRef.current !== null) resize(e.clientX - dragRef.current);
                                }}
                                onLostPointerCapture={() => {
                                    dragRef.current = null;
                                }}
                                onKeyDown={(e) => {
                                    if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
                                        e.preventDefault();
                                        resize(width + (e.key === "ArrowLeft" ? -16 : 16));
                                    }
                                }}
                            />
                        </th>
                        <th
                            scope="col"
                            rowSpan={2}
                            className="bg-neutral-canvas px-xs sticky text-right"
                            style={{ left: width }}
                        >
                            Real
                        </th>
                        {groups.map((group) => (
                            <th
                                key={group.key}
                                scope="colgroup"
                                colSpan={group.columns.length}
                                className="border-neutral-subtle px-xs text-neutral-subtle truncate border-l text-xs font-normal"
                                title={group.label}
                            >
                                {group.label}
                            </th>
                        ))}
                    </tr>
                    <tr>
                        {columns.map(({ key, sample, unit }) => (
                            <th
                                scope="col"
                                key={key}
                                onPointerEnter={() => setFocus({ column: key })}
                                onPointerLeave={() => setFocus(null)}
                                className="px-xs py-3xs hover:bg-neutral-subtle text-right align-top"
                                title={`${sample.description ?? sample.quantity} · ${sample.context}`}
                            >
                                {sample.quantity}{" "}
                                <span className="text-neutral-subtle text-xs font-normal">{unit}</span>
                                {(details ||
                                    (!sample.timeRole &&
                                        !sample.detailsOnly &&
                                        columns.some(
                                            (other) =>
                                                other.key !== key &&
                                                other.sample.group === sample.group &&
                                                other.sample.quantity === sample.quantity,
                                        ))) && (
                                    <div className="text-neutral-subtle line-clamp-2 text-xs font-normal break-words">
                                        {sample.description ?? (sample.timeRole ? null : sample.context)}
                                    </div>
                                )}
                            </th>
                        ))}
                    </tr>
                </thead>
                <tbody>{selected.map((member) => renderRow(member, false))}</tbody>
                <tfoot className="sticky bottom-0 z-20">{renderRow(preview, true)}</tfoot>
            </table>
        </div>
    );
}
