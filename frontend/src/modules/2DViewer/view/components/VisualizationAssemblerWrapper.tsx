import type React from "react";

import {
    type DashboardSelections,
    useInspectorFocus,
    usePublishSelection,
    useSelection,
} from "@framework/LinkedSelection";
import { useEnsembleSet } from "@framework/WorkbenchSession";
import {
    collectGridMembers,
    collectSelectedMembers,
    collectSurfaceMembers,
    describeViewMembers,
    mapReadouts,
    type SelectionData,
} from "@modules/2DViewer/DataProviderFramework/visualization/collectSelectedMembers";
import { makeDrilledWellTrajectoriesLayer2D } from "@modules/2DViewer/DataProviderFramework/visualization/makeDrilledWellTrajectoriesLayer2D";
import { makePlannedWellTrajectoriesLayer2D } from "@modules/2DViewer/DataProviderFramework/visualization/makePlannedWellTrajectoriesLayer2D";
import { makeWellTrajectoriesHoverVisualizationFunctions } from "@modules/2DViewer/DataProviderFramework/visualization/makeWellTrajectoriesHoverVisualizationFunctions";
import {
    DpfSubsurfaceViewerWrapper,
    type DpfSubsurfaceViewerWrapperProps,
} from "@modules/_shared/components/SubsurfaceViewer/DpfSubsurfaceViewerWrapper";
import { DataProviderType } from "@modules/_shared/DataProviderFramework/dataProviders/dataProviderTypes";
import { DrilledWellborePicksProvider } from "@modules/_shared/DataProviderFramework/dataProviders/implementations/DrilledWellborePicksProvider";
import { DrilledWellboreTrajectoriesProvider } from "@modules/_shared/DataProviderFramework/dataProviders/implementations/DrilledWellboreTrajectoriesProvider";
import { FaultPolygonsProvider } from "@modules/_shared/DataProviderFramework/dataProviders/implementations/FaultPolygonsProvider";
import { PlannedWellboreTrajectoriesProvider } from "@modules/_shared/DataProviderFramework/dataProviders/implementations/PlannedWellboreTrajectoriesProvider";
import { RealizationPolygonsProvider } from "@modules/_shared/DataProviderFramework/dataProviders/implementations/RealizationPolygonsProvider";
import {
    AttributeSurfaceProvider,
    type AttributeSurfaceSettings,
} from "@modules/_shared/DataProviderFramework/dataProviders/implementations/surfaceProviders/AttributeSurfaceProvider";
import {
    DepthSurfaceProvider,
    type DepthSurfaceSettings,
} from "@modules/_shared/DataProviderFramework/dataProviders/implementations/surfaceProviders/DepthSurfaceProvider";
import {
    InitialFluidContactSurfaceProvider,
    type InitialFluidContactSurfaceSettings,
} from "@modules/_shared/DataProviderFramework/dataProviders/implementations/surfaceProviders/InitialFluidContactSurfaceProvider";
import {
    SeismicSurfaceProvider,
    type SeismicSurfaceSettings,
} from "@modules/_shared/DataProviderFramework/dataProviders/implementations/surfaceProviders/SeismicSurfaceProvider";
import type {
    SurfaceData,
    SurfaceStoredData,
} from "@modules/_shared/DataProviderFramework/dataProviders/implementations/surfaceProviders/types";
import { type DataProviderManager } from "@modules/_shared/DataProviderFramework/framework/DataProviderManager/DataProviderManager";
import { useVisualizationAssemblerProduct } from "@modules/_shared/DataProviderFramework/hooks/useVisualizationProduct";
import { Setting } from "@modules/_shared/DataProviderFramework/settings/settingsDefinitions";
import { makeColorScaleAnnotation } from "@modules/_shared/DataProviderFramework/visualization/annotations/makeColorScaleAnnotation";
import { makeDepthColorScaleAnnotation } from "@modules/_shared/DataProviderFramework/visualization/annotations/makeDepthColorScaleAnnotation";
import { makeSeismicColorScaleAnnotation } from "@modules/_shared/DataProviderFramework/visualization/annotations/makeSeismicColorScaleAnnotation";
import { makePolygonDataBoundingBox } from "@modules/_shared/DataProviderFramework/visualization/boundingBoxes/makePolygonDataBoundingBox";
import { makeRealizationGridBoundingBox } from "@modules/_shared/DataProviderFramework/visualization/boundingBoxes/makeRealizationGridBoundingBox";
import { makeSurfaceLayerBoundingBox } from "@modules/_shared/DataProviderFramework/visualization/boundingBoxes/makeSurfaceLayerBoundingBox";
import { makeDrilledWellborePicksBoundingBox } from "@modules/_shared/DataProviderFramework/visualization/deckgl/boundingBoxes/makeDrilledWellborePicksBoundingBox";
import { makeWellTrajectoriesBoundingBox } from "@modules/_shared/DataProviderFramework/visualization/deckgl/boundingBoxes/makeWellTrajectoriesBoundingBox";
import { makeAttributeSurfaceLayer } from "@modules/_shared/DataProviderFramework/visualization/deckgl/makeAttributeSurfaceLayer";
import { makeDepthSurfaceLayer } from "@modules/_shared/DataProviderFramework/visualization/deckgl/makeDepthSurfaceLayer";
import { makeInitialFluidContactSurfaceLayer } from "@modules/_shared/DataProviderFramework/visualization/deckgl/makeInitialFluidContactSurfaceLayer";
import { makePolygonsLayer } from "@modules/_shared/DataProviderFramework/visualization/deckgl/makePolygonsLayer";
import { makeRealizationGridLayer } from "@modules/_shared/DataProviderFramework/visualization/deckgl/makeRealizationGridLayer";
import { makeSeismicSurfaceLayer } from "@modules/_shared/DataProviderFramework/visualization/deckgl/makeSeismicSurfaceLayer";
import {
    VisualizationAssembler,
    VisualizationItemType,
    type VisualizationTarget,
} from "@modules/_shared/DataProviderFramework/visualization/VisualizationAssembler";

import { CustomDataProviderType } from "../../DataProviderFramework/customDataProviderImplementations/dataProviderTypes";
import { RealizationGridProvider } from "../../DataProviderFramework/customDataProviderImplementations/RealizationGridProvider";
import { makeDrilledWellborePicksLayer2D } from "../../DataProviderFramework/visualization/makeDrilledWellborePicksLayer2D";

import "../../DataProviderFramework/customDataProviderImplementations/registerAllDataProviders";

const VISUALIZATION_ASSEMBLER = new VisualizationAssembler<
    VisualizationTarget.DECK_GL,
    Record<string, never>,
    Record<string, never>,
    SelectionData
>();

VISUALIZATION_ASSEMBLER.registerDataProviderTransformers<DepthSurfaceSettings, SurfaceData, SurfaceStoredData>(
    DataProviderType.DEPTH_SURFACE,
    DepthSurfaceProvider,
    {
        transformToVisualization: makeDepthSurfaceLayer,
        reduceAccumulatedData: (data, source) =>
            collectSurfaceMembers(
                data,
                source,
                source.getSetting(Setting.SURFACE_NAME),
                source.getSetting(Setting.DEPTH_ATTRIBUTE),
            ),
        transformToBoundingBox: makeSurfaceLayerBoundingBox,
        transformToAnnotations: makeDepthColorScaleAnnotation,
    },
);
VISUALIZATION_ASSEMBLER.registerDataProviderTransformers<
    InitialFluidContactSurfaceSettings,
    SurfaceData,
    SurfaceStoredData
>(DataProviderType.INITIAL_FLUID_CONTACT_SURFACE, InitialFluidContactSurfaceProvider, {
    transformToVisualization: makeInitialFluidContactSurfaceLayer,
    reduceAccumulatedData: (data, source) =>
        collectSurfaceMembers(
            data,
            source,
            source.getSetting(Setting.SURFACE_NAME),
            source.getSetting(Setting.FLUID_CONTACT),
        ),
    transformToBoundingBox: makeSurfaceLayerBoundingBox,
    transformToAnnotations: makeDepthColorScaleAnnotation,
});

VISUALIZATION_ASSEMBLER.registerDataProviderTransformers<SeismicSurfaceSettings, SurfaceData, SurfaceStoredData>(
    DataProviderType.SEISMIC_3D_SURFACE,
    SeismicSurfaceProvider,
    {
        transformToVisualization: makeSeismicSurfaceLayer,
        reduceAccumulatedData: (data, source) =>
            collectSurfaceMembers(
                data,
                source,
                source.getSetting(Setting.FORMATION_NAME),
                source.getSetting(Setting.SEISMIC_ATTRIBUTE),
                source.getSetting(Setting.TIME_POINT),
            ),
        transformToBoundingBox: makeSurfaceLayerBoundingBox,
        transformToAnnotations: makeSeismicColorScaleAnnotation,
    },
);
VISUALIZATION_ASSEMBLER.registerDataProviderTransformers<SeismicSurfaceSettings, SurfaceData, SurfaceStoredData>(
    DataProviderType.SEISMIC_4D_SURFACE,
    SeismicSurfaceProvider,
    {
        transformToVisualization: makeSeismicSurfaceLayer,
        reduceAccumulatedData: (data, source) =>
            collectSurfaceMembers(
                data,
                source,
                source.getSetting(Setting.FORMATION_NAME),
                source.getSetting(Setting.SEISMIC_ATTRIBUTE),
                source.getSetting(Setting.TIME_INTERVAL),
            ),
        transformToBoundingBox: makeSurfaceLayerBoundingBox,
        transformToAnnotations: makeSeismicColorScaleAnnotation,
    },
);
VISUALIZATION_ASSEMBLER.registerDataProviderTransformers<AttributeSurfaceSettings, SurfaceData, SurfaceStoredData>(
    DataProviderType.ATTRIBUTE_STATIC_SURFACE,
    AttributeSurfaceProvider,
    {
        transformToVisualization: makeAttributeSurfaceLayer,
        reduceAccumulatedData: (data, source) =>
            collectSurfaceMembers(
                data,
                source,
                source.getSetting(Setting.FORMATION_NAME),
                source.getSetting(Setting.SURFACE_ATTRIBUTE),
            ),
        transformToBoundingBox: makeSurfaceLayerBoundingBox,
        transformToAnnotations: makeColorScaleAnnotation,
    },
);
VISUALIZATION_ASSEMBLER.registerDataProviderTransformers<AttributeSurfaceSettings, SurfaceData, SurfaceStoredData>(
    DataProviderType.ATTRIBUTE_TIME_STEP_SURFACE,
    AttributeSurfaceProvider,
    {
        transformToVisualization: makeAttributeSurfaceLayer,
        reduceAccumulatedData: (data, source) =>
            collectSurfaceMembers(
                data,
                source,
                source.getSetting(Setting.FORMATION_NAME),
                source.getSetting(Setting.SURFACE_ATTRIBUTE),
                source.getSetting(Setting.TIME_POINT),
            ),
        transformToBoundingBox: makeSurfaceLayerBoundingBox,
        transformToAnnotations: makeColorScaleAnnotation,
    },
);
VISUALIZATION_ASSEMBLER.registerDataProviderTransformers<AttributeSurfaceSettings, SurfaceData, SurfaceStoredData>(
    DataProviderType.ATTRIBUTE_INTERVAL_SURFACE,
    AttributeSurfaceProvider,
    {
        transformToVisualization: makeAttributeSurfaceLayer,
        reduceAccumulatedData: (data, source) =>
            collectSurfaceMembers(
                data,
                source,
                source.getSetting(Setting.FORMATION_NAME),
                source.getSetting(Setting.SURFACE_ATTRIBUTE),
                source.getSetting(Setting.TIME_INTERVAL),
            ),
        transformToBoundingBox: makeSurfaceLayerBoundingBox,
        transformToAnnotations: makeColorScaleAnnotation,
    },
);
VISUALIZATION_ASSEMBLER.registerDataProviderTransformers(DataProviderType.FAULT_POLYGONS, FaultPolygonsProvider, {
    transformToVisualization: makePolygonsLayer,
    transformToBoundingBox: makePolygonDataBoundingBox,
});
VISUALIZATION_ASSEMBLER.registerDataProviderTransformers(
    DataProviderType.REALIZATION_POLYGONS,
    RealizationPolygonsProvider,
    {
        transformToVisualization: makePolygonsLayer,
        reduceAccumulatedData: collectSelectedMembers,
        transformToBoundingBox: makePolygonDataBoundingBox,
    },
);

VISUALIZATION_ASSEMBLER.registerDataProviderTransformers(
    CustomDataProviderType.REALIZATION_GRID_2D,
    RealizationGridProvider,
    {
        transformToVisualization: makeRealizationGridLayer,
        reduceAccumulatedData: collectGridMembers,
        transformToBoundingBox: makeRealizationGridBoundingBox,
        transformToAnnotations: makeColorScaleAnnotation,
    },
);
VISUALIZATION_ASSEMBLER.registerDataProviderTransformers(
    DataProviderType.DRILLED_WELLBORE_PICKS,
    DrilledWellborePicksProvider,
    {
        transformToVisualization: makeDrilledWellborePicksLayer2D,
        transformToBoundingBox: makeDrilledWellborePicksBoundingBox,
    },
);
VISUALIZATION_ASSEMBLER.registerDataProviderTransformers(
    DataProviderType.DRILLED_WELL_TRAJECTORIES,
    DrilledWellboreTrajectoriesProvider,
    {
        transformToVisualization: makeDrilledWellTrajectoriesLayer2D,
        transformToBoundingBox: makeWellTrajectoriesBoundingBox,
        transformToHoverVisualization: makeWellTrajectoriesHoverVisualizationFunctions,
    },
);
VISUALIZATION_ASSEMBLER.registerDataProviderTransformers(
    DataProviderType.PLANNED_WELL_TRAJECTORIES,
    PlannedWellboreTrajectoriesProvider,
    {
        transformToVisualization: makePlannedWellTrajectoriesLayer2D,
        transformToBoundingBox: makeWellTrajectoriesBoundingBox,
        transformToHoverVisualization: makeWellTrajectoriesHoverVisualizationFunctions,
    },
);

export type VisualizationAssemblerWrapperProps = Omit<
    DpfSubsurfaceViewerWrapperProps,
    "visualizationAssemblerProduct" | "visualizationMode" | "moduleInstanceId"
> & {
    dataProviderManager: DataProviderManager;
    selections: DashboardSelections;
};

export function VisualizationAssemblerWrapper(props: VisualizationAssemblerWrapperProps): React.ReactNode {
    const assemblerProduct = useVisualizationAssemblerProduct(props.dataProviderManager, VISUALIZATION_ASSEMBLER);
    const ensembleSet = useEnsembleSet(props.workbenchSession);
    const selection: SelectionData = assemblerProduct.isRestoringState ? {} : assemblerProduct.accumulatedData;
    const contexts: Record<string, string[]> = {};
    const source = props.viewContext.getInstanceIdString();
    const focused = useInspectorFocus(props.selections, source);
    const [wellbore] = useSelection(props.selections.inspectedWellbore);
    const focusedViews: string[] = [];
    usePublishSelection(props.selections.readouts, source, mapReadouts(selection, source));
    usePublishSelection(
        props.selections.members,
        props.viewContext.getInstanceIdString(),
        Object.values(selection.byProvider ?? {}).map(({ ensemble, realization }) => ({
            ensemble: ensemble.toString(),
            realization,
        })),
    );
    // The assembler accumulates across sibling views, so match only providers rendered in this viewport.
    const children = assemblerProduct.children.map((view) => {
        if (view.itemType !== VisualizationItemType.GROUP) return view;
        const { label, color, details } = describeViewMembers(selection, view.children, ensembleSet);
        if (!label) return view;
        if (view.children.some((child) => focused.some((row) => row.provider === child.id))) focusedViews.push(view.id);
        contexts[view.id] = details;
        const name = /^View( \(\d+\))?$/.test(view.name) ? label : `${view.name} - ${label}`;
        return { ...view, name, color: color ?? view.color };
    });

    return (
        <DpfSubsurfaceViewerWrapper
            {...props}
            visualizationMode="2D"
            inspectedWellboreUuid={wellbore?.uuid}
            viewContexts={contexts}
            focusedViews={focusedViews}
            visualizationAssemblerProduct={{ ...assemblerProduct, children }}
            moduleInstanceId={props.viewContext.getInstanceIdString()}
        />
    );
}
