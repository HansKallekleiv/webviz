import React from "react";

import { SurfaceStatisticFunction_api } from "@api";
import { EnsembleSet } from "@framework/EnsembleSet";
import { HoverService, HoverTopic, useInspectionLockShortcut } from "@framework/HoverService";
import { InspectorPanel } from "@framework/internal/components/Content/private-components/InspectorPanel";
import type { InspectorPanelState } from "@framework/internal/Dashboard";
import { DashboardSelections, usePublishSelection } from "@framework/LinkedSelection";
import { RegularEnsembleIdent } from "@framework/RegularEnsembleIdent";
import {
    collectSurfaceMembers,
    describeViewMembers,
    mapReadouts,
} from "@modules/2DViewer/DataProviderFramework/visualization/collectSelectedMembers";
import { LinkedMemberPlot } from "@modules/_shared/components/LinkedMemberPlot";
import { ViewportLabel } from "@modules/_shared/components/ViewportLabel/ViewportLabel";
import { WebvizWellsLayer } from "@modules/_shared/customDeckGlLayers/WebvizWellsLayer";
import { Representation } from "@modules/_shared/DataProviderFramework/settings/implementations/RepresentationSetting";
import { Setting } from "@modules/_shared/DataProviderFramework/settings/settingsDefinitions";
import { getInspectedWellbore } from "@modules/_shared/utils/subsurfaceViewerLayers";
import { Inspector } from "@modules/Inspector/Inspector";

const ensemble = new RegularEnsembleIdent("12345678-1234-4321-8123-123456789abc", "A");
const members = [
    { ensemble: ensemble.toString(), realization: 0 },
    { ensemble: ensemble.toString(), realization: 17 },
];
const layout = { width: 430, height: 300, showlegend: false };
const ensembleSet = new EnsembleSet([]);

export function ComparisonHarness() {
    const [links] = React.useState(() => ({ selections: new DashboardSelections(), hoverService: new HoverService() }));
    const displayed = Array.from({ length: 20 }, (_, i) => ({
        ensemble: new RegularEnsembleIdent(
            "12345678-1234-4321-8123-123456789abc",
            `very-long-ensemble-${i}`,
        ).toString(),
        realization: 0,
    }));
    usePublishSelection(links.selections.members, "maps", displayed);
    usePublishSelection(
        links.selections.readouts,
        "series",
        displayed.flatMap((member) => {
            const item = {
                group: "Simulation Time Series" as const,
                member,
                source: "series",
                quantity: "FGIP",
                unit: "Sm³",
            };
            return [
                {
                    ...item,
                    timeRole: "Active" as const,
                    heading: "Display date · 2020-01-01",
                    context: "2020-01-01",
                    value: 911e6,
                },
                {
                    ...item,
                    timeRole: "Hover" as const,
                    heading: "Cursor date · 2021-01-01",
                    context: "2021-01-01",
                    value: 1117e6,
                },
            ];
        }),
    );
    return (
        <div style={{ width: 430, height: 180 }}>
            <Inspector {...links} moduleInstanceId="inspector" ensembleSet={ensembleSet} />
        </div>
    );
}

const samples = Array.from({ length: 200 }, (_, i) => Date.UTC(2020, 0, i + 1));
const curves: Plotly.Data[] = Array.from({ length: 100 }, (_, realization) => ({
    type: "scattergl",
    mode: "lines",
    uid: `curve-${realization}`,
    x: samples,
    y: samples.map((_, i) => realization + i / 40),
    line: { color: "blue" },
    meta: { ensemble: ensemble.toString(), realization, vector: "FOPT" },
}));
const distribution: Plotly.Data[] = [
    {
        type: "histogram",
        x: curves.map((_, i) => i),
        marker: { color: "blue" },
        meta: { members: curves.map((curve) => curve.meta), result: "STOIIP" },
    },
];

export function HoverLoadHarness() {
    const [links] = React.useState(() => ({
        selections: new DashboardSelections(),
        hoverService: new HoverService(),
        moduleInstanceId: "series",
        activeTime: samples[0],
        timeSeries: { showTimestampMarker: false },
    }));
    const countRef = React.useRef(0);
    const counterRef = React.useRef<HTMLOutputElement>(null);
    const volumeRef = React.useRef<HTMLOutputElement>(null);
    const afterVolume = React.useCallback(() => {
        if (volumeRef.current) volumeRef.current.value = String(Number(volumeRef.current.value) + 1);
    }, []);
    const afterPlot = React.useCallback(() => {
        if (counterRef.current) counterRef.current.value = String(++countRef.current);
    }, []);
    usePublishSelection(links.selections.members, "map", [members[0]]);
    return (
        <div>
            <button
                onClick={() =>
                    links.hoverService.updateHoverValue(HoverTopic.ENSEMBLE_MEMBER, { ...members[1] }, "series")
                }
            >
                Repeat hover
            </button>
            <button
                onClick={() => {
                    links.hoverService.updateHoverValue(
                        HoverTopic.ENSEMBLE_MEMBER,
                        { ...members[1], realization: 25 },
                        "series",
                    );
                    links.hoverService.updateHoverValue(HoverTopic.TIMESTAMP, samples[100], "series");
                }}
            >
                Change hover
            </button>
            <output ref={counterRef} data-testid="series-renders" />
            <div style={{ width: 430, height: 300 }}>
                <LinkedMemberPlot
                    readoutHeading={({ timeRole, context }) =>
                        timeRole === "Active" ? "Reference" : context ? `Cursor · ${context}` : "Hover a curve"
                    }
                    links={links}
                    data={curves}
                    layout={{ ...layout, xaxis: { type: "date" } }}
                    onAfterPlot={afterPlot}
                    onHover={(event) =>
                        links.hoverService.updateHoverValue(
                            HoverTopic.TIMESTAMP,
                            samples[event.points[0].pointIndex],
                            "series",
                        )
                    }
                    onUnhover={() => links.hoverService.updateHoverValue(HoverTopic.TIMESTAMP, null, "series")}
                />
            </div>
            <Inspector {...links} moduleInstanceId="inspector" ensembleSet={ensembleSet} />
            <output ref={volumeRef} data-testid="volume-renders" />
            <div data-testid="distribution">
                <LinkedMemberPlot
                    readoutHeading="Distribution"
                    links={{
                        selections: links.selections,
                        hoverService: links.hoverService,
                        moduleInstanceId: "volume",
                    }}
                    data={distribution}
                    layout={layout}
                    onAfterPlot={afterVolume}
                />
            </div>
        </div>
    );
}

export function InspectorDockHarness() {
    const containerRef = React.useRef<HTMLDivElement>(null);
    const [links] = React.useState(() => ({ selections: new DashboardSelections(), hoverService: new HoverService() }));
    const [state, setState] = React.useState<InspectorPanelState>({ visible: true, expanded: true, height: 168 });
    usePublishSelection(links.selections.members, "map", [members[0]]);
    useInspectionLockShortcut(links.hoverService, true);
    function pick(name: string) {
        const info = {
            layer: new WebvizWellsLayer({ id: "test-wells" }),
            color: null,
            index: 0,
            picked: true,
            x: 0,
            y: 0,
            pixelRatio: 1,
            object: {
                properties: {
                    uuid: `id-${name}`,
                    name,
                    purpose: "Production",
                    endMd: 850,
                    horizontalDisplacement: 0,
                    screens: [{ mdStart: 500, mdEnd: 750 }],
                    perforations: [],
                },
            },
            readout: {
                name,
                properties: [
                    { name: "MD", value: 0 },
                    { name: "TVD", value: null },
                ],
            },
        };
        const well = getInspectedWellbore([info]);
        if (well) links.selections.inspectWellbore(well);
    }
    return (
        <div ref={containerRef} className="flex h-[600px] flex-col">
            <div data-testid="grid" className="min-h-0 flex-1">
                <button
                    onClick={() =>
                        links.hoverService.updateHoverValue(HoverTopic.ENSEMBLE_MEMBER, members[1], "series")
                    }
                >
                    Preview R17
                </button>
                <button onClick={() => pick("A-4")}>Pick A-4</button>
                <button onClick={() => pick("B-5")}>Pick B-5</button>
                {!state.visible && <button onClick={() => setState({ ...state, visible: true })}>Show dock</button>}
            </div>
            {state.visible && (
                <InspectorPanel
                    {...links}
                    containerRef={containerRef}
                    ensembleSet={ensembleSet}
                    state={state}
                    onChange={(change) => setState((previous) => ({ ...previous, ...change }))}
                />
            )}
        </div>
    );
}

export function LinkedMemberHarness() {
    const [links] = React.useState(() => ({ selections: new DashboardSelections(), hoverService: new HoverService() }));
    useInspectionLockShortcut(links.hoverService, true);
    const [representation, setRepresentation] = React.useState(Representation.REALIZATION);
    const settings = {
        [Setting.ENSEMBLE]: ensemble,
        [Setting.REALIZATION]: 0,
        [Setting.REPRESENTATION]: representation,
        [Setting.STATISTIC_FUNCTION]: SurfaceStatisticFunction_api.MEAN,
    };
    const selection = collectSurfaceMembers(
        {},
        { id: "surface", isLoading: false, getSetting: (key) => settings[key] },
        "VOLANTIS GP. Top",
        "Depth",
    );
    const surface = selection.byProvider?.surface;
    const view = describeViewMembers(selection, [{ id: "surface" }], ensembleSet);
    usePublishSelection(links.selections.readouts, "map", mapReadouts(selection, "map"));
    usePublishSelection(
        links.selections.members,
        "map",
        surface ? [{ ensemble: surface.ensemble.toString(), realization: surface.realization }] : [],
    );
    return (
        <div>
            <button onClick={() => setRepresentation(Representation.ENSEMBLE_STATISTICS)}>Show mean surface</button>
            <ViewportLabel name={view.label} color={null} layers={view.details} />
            <div data-testid="inspector">
                <Inspector {...links} moduleInstanceId="inspector" ensembleSet={ensembleSet} />
            </div>
            <div data-testid="volume">
                <LinkedMemberPlot
                    readoutHeading="Inplace Volumes"
                    links={{ ...links, moduleInstanceId: "volume" }}
                    layout={{
                        ...layout,
                        annotations: [
                            {
                                text: "A",
                                xref: "paper",
                                yref: "paper",
                                x: 0.5,
                                y: 1,
                                showarrow: false,
                            },
                        ],
                    }}
                    data={[
                        {
                            type: "histogram",
                            x: [10, 20],
                            marker: { color: "blue" },
                            meta: { members, result: "STOIIP", context: "simgrid" },
                        },
                        {
                            type: "scatter",
                            mode: "markers",
                            x: [10, 20],
                            y: [-2, -2],
                            customdata: [0, 17],
                            meta: { members },
                        },
                    ]}
                />
            </div>
            <div data-testid="series">
                <LinkedMemberPlot
                    readoutHeading={({ timeRole }) => (timeRole === "Active" ? "Display date" : "Hover a time series")}
                    links={{ ...links, moduleInstanceId: "series", activeTime: 0 }}
                    layout={{ ...layout, showlegend: true }}
                    data={members.map((meta, index) => ({
                        type: "scatter",
                        mode: "lines+markers",
                        uid: `member-${index}`,
                        name: "A",
                        legendgroup: ensemble.toString(),
                        showlegend: index === 0,
                        line: { color: "blue" },
                        x: [0, 1],
                        y: [index, index],
                        meta: { ...meta, vector: "FOPT", unit: "Sm³" },
                    }))}
                />
            </div>
        </div>
    );
}
