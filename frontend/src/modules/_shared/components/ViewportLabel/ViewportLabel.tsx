import type React from "react";

export type ViewportLabelProps = {
    name: string;
    color: string | null;
    layers?: string[];
    inspected?: boolean;
};

export function ViewportLabel(props: ViewportLabelProps): React.ReactNode {
    return (
        <div className="font-bolder gap-x-2xs text-body-base flex items-center justify-center">
            {props.inspected && <div className="border-accent-strong pointer-events-none absolute inset-1 border-2" />}
            <div className="gap-x-2xs font-bolder px-2xs py-3xs bg-surface/50 text-body-base flex items-center rounded-sm backdrop-blur-sm">
                <div
                    className="border-neutral-subtle h-3 w-3 rounded-full border"
                    style={{ backgroundColor: props.color ?? undefined }}
                />
                <div className="min-w-0">
                    <div>{props.name}</div>
                    {props.layers?.length === 1 && (
                        <div className="truncate text-xs font-normal" title={props.layers[0]}>
                            {props.layers[0]}
                        </div>
                    )}
                    {props.layers && props.layers.length > 1 && (
                        <details className="pointer-events-auto text-xs font-normal">
                            <summary className="cursor-pointer">{props.layers.length} layers</summary>
                            <div className="whitespace-pre-line">{props.layers.join("\n")}</div>
                        </details>
                    )}
                </div>
            </div>
        </div>
    );
}
