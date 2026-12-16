import React from "react";

import { isEqual, uniqWith } from "lodash-es";

export type EnsembleMember = { ensemble: string; realization: number };
export type ZoneSelection = { ensemble: string; zone: string };
export type InspectedWellbore = {
    uuid: string;
    name: string;
    purpose?: string;
    status?: string;
    md?: number;
    tvd?: number;
    parentWellbore?: string;
    endMd?: number;
    endTvdMsl?: number;
    horizontalDisplacement?: number;
    perforations?: number;
    screens?: number;
};
export type MemberReadout = {
    group: string;
    heading: string;
    detailsOnly?: boolean;
    provider?: string;
    description?: string;
    timeRole?: "Active" | "Hover";
    percentile?: number;
    unit?: string;
    source: string;
    member: EnsembleMember;
    quantity: string;
    context: string;
    value: string | number;
};

export class LinkedSelection<T> {
    private readonly sources = new Map<string, readonly T[]>();
    private readonly listeners = new Set<() => void>();
    private snapshot: readonly T[] = [];

    subscribe = (listener: () => void) => {
        this.listeners.add(listener);
        return () => this.listeners.delete(listener);
    };

    getSnapshot = () => this.snapshot;

    publish(source: string, values: readonly T[]) {
        const previous = this.sources.get(source);
        if (previous ? isEqual(previous, values) : !values.length) return;
        if (values.length) {
            this.sources.set(source, values);
        } else {
            this.sources.delete(source);
        }
        const next = uniqWith([...this.sources.values()].flat(), isEqual);
        if (isEqual(next, this.snapshot)) return;
        this.snapshot = next;
        this.listeners.forEach((listener) => listener());
    }
}

export class DashboardSelections {
    private wellbore?: InspectedWellbore;
    readonly inspectedWellbore = new LinkedSelection<InspectedWellbore>();
    private inspectorVisible = false;

    setInspectorVisible(visible: boolean) {
        this.inspectorVisible = visible;
        this.inspectedWellbore.publish("inspector", visible && this.wellbore ? [this.wellbore] : []);
    }

    inspectWellbore(wellbore?: InspectedWellbore) {
        if (!this.inspectorVisible) return;
        this.wellbore = wellbore;
        this.inspectedWellbore.publish("inspector", wellbore ? [wellbore] : []);
    }

    readonly inspectorFocus = new LinkedSelection<MemberReadout>();
    readonly members = new LinkedSelection<EnsembleMember>();
    readonly zones = new LinkedSelection<ZoneSelection>();
    readonly readouts = new LinkedSelection<MemberReadout>();
}

export function usePublishSelection<T>(channel: LinkedSelection<T>, source: string, values: readonly T[]) {
    React.useEffect(() => {
        channel.publish(source, values);
    }, [channel, source, values]);
    React.useEffect(() => () => channel.publish(source, []), [channel, source]);
}

export function useSelection<T>(channel: LinkedSelection<T>) {
    return React.useSyncExternalStore(channel.subscribe, channel.getSnapshot);
}

export function useInspectorFocus(selections: DashboardSelections, source: string) {
    const channel = selections.inspectorFocus;
    const getFocus = React.useMemo(() => {
        let previous: MemberReadout[] = [];
        return () => {
            const next = channel.getSnapshot().filter((row) => row.source === source);
            if (!isEqual(previous, next)) previous = next;
            return previous;
        };
    }, [channel, source]);
    return React.useSyncExternalStore(channel.subscribe, getFocus);
}
