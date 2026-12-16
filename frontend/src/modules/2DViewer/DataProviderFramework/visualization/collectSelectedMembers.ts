import type { EnsembleSet } from "@framework/EnsembleSet";
import type { MemberReadout } from "@framework/LinkedSelection";
import type { RegularEnsembleIdent } from "@framework/RegularEnsembleIdent";
import { getGridTimeOrIntervalStr } from "@modules/_shared/DataProviderFramework/dataProviders/dependencyFunctions/gridPropertyTimeFunctions";
import { Representation } from "@modules/_shared/DataProviderFramework/settings/implementations/RepresentationSetting";
import { TimeType } from "@modules/_shared/DataProviderFramework/settings/implementations/TimeTypeSetting";
import { Setting } from "@modules/_shared/DataProviderFramework/settings/settingsDefinitions";
import type { TransformerArgs } from "@modules/_shared/DataProviderFramework/visualization/VisualizationAssembler";
import { makeDistinguishableEnsembleDisplayName } from "@modules/_shared/ensembleNameUtils";
import { getSurfaceAttributeDisplayLabel, type SurfaceAttribute } from "@modules/_shared/Surface";

export type SelectionData = {
    byProvider?: Record<string, { ensemble: RegularEnsembleIdent; realization: number }>;
    layers?: Record<
        string,
        { ensemble: RegularEnsembleIdent; representation: string; fields: Record<string, string | null | undefined> }
    >;
};
type MemberSource<T extends Setting = never> = Pick<
    TransformerArgs<readonly [Setting.ENSEMBLE, Setting.REALIZATION, T], unknown>,
    "id" | "isLoading" | "getSetting"
>;

export function collectSelectedMembers(
    data: SelectionData,
    { id, getSetting, isLoading }: MemberSource,
): SelectionData {
    const ensemble = getSetting(Setting.ENSEMBLE);
    const realization = getSetting(Setting.REALIZATION);
    if (isLoading || !ensemble || realization === null) return data;
    return { byProvider: { ...data.byProvider, [id]: { ensemble, realization } } };
}

export function describeViewMembers(
    data: SelectionData,
    children: readonly { id: string }[],
    ensembleSet: EnsembleSet,
) {
    const labels = new Set<string>();
    const colors = new Set<string>();
    const layers: { label: string; description: string }[] = [];
    for (const child of children) {
        const layer = data.layers?.[child.id];
        if (!layer) continue;
        const name = makeDistinguishableEnsembleDisplayName(layer.ensemble, ensembleSet.getEnsembleArray());
        const label = `${name} ${layer.representation}`;
        labels.add(label);
        layers.push({ label, description: Object.values(layer.fields).filter(Boolean).join(" · ") });
        const color = ensembleSet.findEnsemble(layer.ensemble)?.getColor();
        if (color) colors.add(color);
    }
    const label = labels.size > 1 ? `${labels.size} datasets` : [...labels].join("");
    const details = layers.map((layer) =>
        labels.size > 1 ? `${layer.label} · ${layer.description}` : layer.description,
    );
    return { label, details, color: colors.size === 1 ? [...colors][0] : undefined };
}

export function mapReadouts(data: SelectionData, source: string): MemberReadout[] {
    return Object.entries(data.byProvider ?? {}).flatMap(([id, member]) => {
        const layer = data.layers?.[id];
        if (!layer) return [];
        return Object.entries(layer.fields).flatMap(([quantity, value]): MemberReadout[] =>
            value
                ? [
                      {
                          group: "2D Viewer",
                          heading: "Map layers",
                          detailsOnly: true,
                          source,
                          provider: id,
                          member: { ensemble: member.ensemble.toString(), realization: member.realization },
                          quantity,
                          context: "",
                          value,
                      },
                  ]
                : [],
        );
    });
}

export function collectSurfaceMembers(
    data: SelectionData,
    source: MemberSource<Setting.REPRESENTATION | Setting.STATISTIC_FUNCTION>,
    surface: string | null,
    attribute: SurfaceAttribute | string | null,
    time?: string | null,
): SelectionData {
    const ensemble = source.getSetting(Setting.ENSEMBLE);
    const mode = source.getSetting(Setting.REPRESENTATION);
    if (source.isLoading || !ensemble || !mode) return data;
    const next = mode === Representation.REALIZATION ? collectSelectedMembers(data, source) : data;
    const selected = next.byProvider?.[source.id];
    if (mode === Representation.REALIZATION && !selected) return data;
    const representation = selected
        ? `R${selected.realization}`
        : mode === Representation.ENSEMBLE_STATISTICS
          ? (source.getSetting(Setting.STATISTIC_FUNCTION) ?? mode)
          : mode;
    const property =
        attribute && typeof attribute !== "string" ? getSurfaceAttributeDisplayLabel(attribute) : attribute;
    const fields = { Surface: surface, Attribute: property, Time: time };
    return { ...next, layers: { ...data.layers, [source.id]: { ensemble, representation, fields } } };
}

export function collectGridMembers(
    data: SelectionData,
    source: MemberSource<
        | Setting.OPACITY_PERCENT
        | Setting.ATTRIBUTE
        | Setting.GRID_NAME
        | Setting.GRID_LAYER_K
        | Setting.TIME_TYPE
        | Setting.TIME_POINT
        | Setting.TIME_INTERVAL
        | Setting.TIME_POINT_PAIR
    >,
) {
    const { getSetting, id } = source;
    if (getSetting(Setting.OPACITY_PERCENT) === 0) return data;
    const next = collectSelectedMembers(data, source);
    const member = next.byProvider?.[id];
    if (!member) return data;
    const type = getSetting(Setting.TIME_TYPE);
    const time =
        type === TimeType.COMPUTED_INTERVAL
            ? getSetting(Setting.TIME_POINT_PAIR)?.join(" to ")
            : getGridTimeOrIntervalStr(type, getSetting(Setting.TIME_POINT), getSetting(Setting.TIME_INTERVAL));
    const k = getSetting(Setting.GRID_LAYER_K);
    const fields = {
        Attribute: getSetting(Setting.ATTRIBUTE),
        Grid: getSetting(Setting.GRID_NAME),
        K: k === null ? null : `K = ${k}`,
        Time: time,
    };
    return {
        ...next,
        layers: {
            ...data.layers,
            [id]: { ensemble: member.ensemble, representation: `R${member.realization}`, fields },
        },
    };
}
