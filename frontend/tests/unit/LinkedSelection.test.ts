import type { Data } from "plotly.js";
import { expect, test } from "vitest";

import { EnsembleSet } from "@framework/EnsembleSet";
import { HoverService, HoverTopic } from "@framework/HoverService";
import { DashboardSelections } from "@framework/LinkedSelection";
import { RegularEnsembleIdent } from "@framework/RegularEnsembleIdent";
import { describeViewMembers } from "@modules/2DViewer/DataProviderFramework/visualization/collectSelectedMembers";
import { BarSortBy } from "@modules/_shared/InplaceVolumes/plotOptions";
import { Column, ColumnType, Table } from "@modules/_shared/InplaceVolumes/Table";
import { indicateMembers, memberAtPoint } from "@modules/_shared/utils/plotly/linkedMembers";
import { PlotType } from "@modules/InplaceVolumesNew/typesAndEnums";
import { makePlotData } from "@modules/InplaceVolumesNew/view/utils/plotComponentUtils";

const selected = { ensemble: "A", realization: 0 };
const hovered = { ensemble: "A", realization: 17 };
const unrelated = { ensemble: "B", realization: 0 };

test("locking snapshots pending member and time updates and resumes at the current pointer", () => {
    const service = new HoverService();
    service.updateHoverValue(HoverTopic.ENSEMBLE_MEMBER, hovered, "series");
    service.updateHoverValue(HoverTopic.TIMESTAMP, 0, "series");
    service.setInspectionLocked(true);
    service.updateHoverValue(HoverTopic.TIMESTAMP, null, "series");
    service.updateHoverValue(HoverTopic.ENSEMBLE_MEMBER, unrelated, "volume");
    for (const id of ["series", "volume", "inspector"]) {
        expect(service.getTopicValue(HoverTopic.TIMESTAMP, id)).toBe(0);
        expect(service.getTopicValue(HoverTopic.ENSEMBLE_MEMBER, id)).toEqual(hovered);
    }
    service.setInspectionLocked(false);
    expect(service.getTopicValue(HoverTopic.TIMESTAMP, "inspector")).toBeNull();
    expect(service.getTopicValue(HoverTopic.ENSEMBLE_MEMBER, "inspector")).toEqual(unrelated);
});

test("replacing or removing one provider preserves other selections, including duplicates", () => {
    const dashboard = new DashboardSelections();
    dashboard.members.publish("map1", [selected, selected]);
    dashboard.members.publish("map2", [selected]);
    dashboard.members.publish("map1", [unrelated]);
    expect(dashboard.members.getSnapshot()).toEqual([unrelated, selected]);
    dashboard.members.publish("map1", []);
    expect(dashboard.members.getSnapshot()).toEqual([selected]);
    expect(new DashboardSelections().members.getSnapshot()).toEqual([]);
});

test("hovering another member adds an independent curve without matching the same number in B", () => {
    const data: Data[] = [selected, unrelated, hovered].map((meta) => ({
        type: "scattergl",
        meta,
        line: { color: "green", width: 1 },
    }));
    const result = indicateMembers(data, [selected], hovered);
    expect(result.data[1]).toMatchObject({ opacity: 0.25 });
    expect(result.data.slice(data.length)).toMatchObject([
        { meta: selected, line: { color: "white", width: 6 } },
        { meta: selected, line: { color: "green", width: 3 } },
    ]);
    expect(result.hoverCurves).toMatchObject([{ meta: hovered, line: { dash: "dash" } }]);
    expect(result.data).toEqual(indicateMembers(data, [selected], null).data);
    expect(indicateMembers(data, [selected], selected)).toEqual(indicateMembers(data, [selected], null));
    expect(data[0]).toMatchObject({ line: { width: 1 } });
});

test("native histogram marks actual values after missing rows; only the rug publishes members", () => {
    const table = new Table([
        new Column("ENSEMBLE", ColumnType.ENSEMBLE, ["A", "B"], [0, 0, 1, 0]),
        new Column("REAL", ColumnType.REAL, ["0", "1", "17"], [0, 1, 0, 2]),
        new Column("STOIIP", ColumnType.RESULT, [12, NaN, 20, 32], [0, 1, 2, 3]),
    ]);
    const options = {
        plotType: PlotType.HISTOGRAM,
        firstResultName: "STOIIP",
        secondResultNameOrSelectorName: "",
        histogramBins: 2,
        barSortBy: BarSortBy.Xvalues,
        showStatisticalMarkers: false,
        showRealizationPoints: true,
        showPercentageInBar: false,
        showStatisticalLabels: false,
        filterContext: { TABLE_NAME: "simgrid", ZONE: "Upper" },
        subplotBy: "ENSEMBLE",
    };
    const entry = { table, color: "red", colorKey: "simgrid", colorLabel: "simgrid" };
    const traces = makePlotData({ ...options, colorBy: "TABLE_NAME" })([entry], "iter-0");
    const other = makePlotData({ ...options, colorBy: "ENSEMBLE" })([{ ...entry, colorLabel: "iter-3" }], "iter-3");
    for (const plot of [traces, other]) {
        expect(indicateMembers(plot, [selected], null).readouts[0].context).toBe("TABLE_NAME: simgrid · ZONE: Upper");
    }
    const [histogram, rug] = traces;
    expect(histogram).toMatchObject({ type: "histogram", x: [12, 20, 32] });
    expect(indicateMembers(traces, [selected], hovered).data.slice(traces.length)).toMatchObject([
        { x: [12], y: [-2], marker: { color: "red", symbol: "triangle-up" } },
        { x: [32], y: [-2], marker: { color: "red", symbol: "triangle-up-open" } },
    ]);
    expect(memberAtPoint({ data: histogram, pointNumber: 0, customdata: 0, x: 12 })).toBeNull();
    expect(memberAtPoint({ data: rug, pointNumber: 2, customdata: 0, x: 20 })).toEqual(unrelated);
});

test("sibling map views and curve legends keep same-number realizations distinct", () => {
    const uuid = "12345678-1234-4321-8123-123456789abc";
    const a = new RegularEnsembleIdent(uuid, "iter-0");
    const b = new RegularEnsembleIdent(uuid, "iter-3");
    const selection = {
        layers: {
            left: { ensemble: a, representation: "R77", fields: { Attribute: "Depth" } },
            right: { ensemble: b, representation: "R77", fields: { Attribute: "Depth" } },
        },
    };
    const set = new EnsembleSet([]);
    expect(describeViewMembers(selection, [{ id: "left" }], set).label).toBe("iter-0 R77");
    expect(describeViewMembers(selection, [{ id: "right" }], set).label).toBe("iter-3 R77");
    const members = [a, b].map((id) => ({ ensemble: id.toString(), realization: 77 }));
    const curves: Data[] = members.map((meta, i) => ({
        type: "scattergl",
        meta,
        line: { color: i ? "orange" : "blue" },
        legendgroup: meta.ensemble,
    }));
    const legends: Data[] = [a, b].map((id) => ({
        type: "scatter",
        name: id.getEnsembleName(),
        showlegend: true,
        legendgroup: id.toString(),
    }));
    const { data } = indicateMembers([...curves, ...legends], members, null);
    expect(data.slice(2, 4)).toEqual(legends);
    expect(data.slice(4).map((trace) => trace.type === "scattergl" && trace.line?.color)).toEqual([
        "white",
        "blue",
        "white",
        "orange",
    ]);
});

test("active and hovered timestamps remain independent and never substitute a nearby sample", () => {
    const curve: Data = {
        type: "scattergl",
        x: [0, 1000],
        y: [1, 2],
        meta: { ...selected, vector: "FOPT", unit: "Sm³" },
    };
    const read = (time: number) => indicateMembers([curve], [selected], null, "series", 0, time).readouts;
    expect(read(1000)).toMatchObject([
        { value: 1, unit: "Sm³", timeRole: "Active" },
        { value: 2, unit: "Sm³", timeRole: "Hover" },
    ]);
    expect(read(500)).toMatchObject([{ value: 1 }, { value: "No sample" }]);
    expect(read(0)).toMatchObject([
        { value: 1, timeRole: "Active" },
        { value: 1, timeRole: "Hover" },
    ]);
});
