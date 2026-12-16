import { expect, test } from "@playwright/experimental-ct-react";

import {
    ComparisonHarness,
    HoverLoadHarness,
    InspectorDockHarness,
    LinkedMemberHarness,
} from "./support/LinkedMemberHarness";

test("comparison keeps identities and hover visible while scrolling, with common units across dates", async ({
    mount,
    page,
}) => {
    await mount(<ComparisonHarness />);
    const table = page.getByRole("table");
    const first = table.getByRole("row").filter({ hasText: "very-long-ensemble-0" });
    await expect(first.getByRole("cell")).toHaveText(["R0", "911", "1117"]);
    await expect(table.getByRole("columnheader", { name: "FGIP MSm³" })).toHaveCount(2);
    await expect(table.getByRole("columnheader", { name: /Display date · 2020/ })).toBeVisible();
    await expect(table.getByRole("columnheader", { name: /Cursor date · 2021/ })).toBeVisible();
    const resize = table.getByRole("separator");
    await resize.press("ArrowRight");
    await expect(resize).toHaveAttribute("aria-valuenow", "208");
    const real = first.getByRole("cell", { name: "R0" });
    const preview = table.getByRole("rowheader", { name: /Hovered/ });
    const x = (await real.boundingBox())?.x;
    const y = (await preview.boundingBox())?.y;
    await table.evaluate((el) => el.parentElement!.scrollTo(100, 100));
    expect(await table.evaluate((el) => el.parentElement!.scrollLeft)).toBe(100);
    expect(await table.evaluate((el) => el.parentElement!.scrollTop)).toBe(100);
    await expect.poll(async () => (await real.boundingBox())?.x).toBe(x);
    expect((await preview.boundingBox())?.y).toBe(y);
});

test("member and date hover do not redraw a dense WebGL plot", async ({ mount, page }) => {
    test.setTimeout(30000);
    await mount(<HoverLoadHarness />);
    const repeat = page.getByRole("button", { name: "Repeat hover" });
    const counter = page.getByTestId("series-renders");
    const volumeCounter = page.getByTestId("volume-renders");
    const markers = page.getByTestId("distribution").locator(".scatterlayer .point");
    await expect(markers).toHaveCount(1);
    await expect(counter).toHaveText(/\d+/);
    const hoverColumn = page.getByRole("columnheader", { name: "FOPT" }).last();
    const hoverCell = page.getByRole("row", { name: /A R0/ }).getByRole("cell").last();
    await expect(page.getByRole("columnheader", { name: "FOPT" })).toHaveCount(2);
    await expect(hoverCell).toHaveText("—");
    const initialColumn = await hoverColumn.boundingBox();
    const idleHeading = page.getByRole("columnheader", { name: "Hover a curve" });
    await expect(idleHeading).toBeVisible();
    const start = await counter.innerText();
    await repeat.click();
    await expect(page.getByRole("row", { name: /Hovered/ })).toContainText("R17");
    await expect(markers).toHaveCount(2);
    const initialVolumeRenders = await volumeCounter.innerText();
    const curve = page.locator('div[aria-hidden="true"] svg path[stroke-dasharray]');
    await expect(curve).toHaveAttribute("d", /^M/);
    const firstPath = await curve.getAttribute("d");
    await repeat.evaluate(async (button) => {
        for (let i = 0; i < 12; i++) {
            button.dispatchEvent(new MouseEvent("click", { bubbles: true }));
            await new Promise(requestAnimationFrame);
        }
    });
    expect(await counter.innerText()).toBe(start);
    expect(await volumeCounter.innerText()).toBe(initialVolumeRenders);
    await page.getByRole("button", { name: "Change hover" }).click();
    await expect(hoverCell).toHaveText("2.5");
    await expect(page.getByRole("columnheader", { name: "Cursor · 2020-04-10" })).toBeVisible();
    expect(await hoverColumn.boundingBox()).toEqual(initialColumn);
    await expect(page.getByRole("row", { name: /Hovered/ })).toContainText("R25");
    await expect(curve).not.toHaveAttribute("d", firstPath!);
    const dateLine = page.locator('div[aria-hidden="true"] svg line[stroke-dasharray]');
    const position = await dateLine.evaluate(
        (line) => Number(line.getAttribute("x1")) / line.parentElement!.clientWidth,
    );
    expect(position).toBeCloseTo(100 / 199, 2);
    await expect(page.getByText("2020-04-10", { exact: true })).toBeVisible();
    const area = page.locator(".nsewdrag").first();
    const bounds = await area.boundingBox();
    if (!bounds) throw new Error("Missing Plotly drag area");
    await page.mouse.move(bounds.x + 10, bounds.y + 20);
    await page.mouse.move(bounds.x + bounds.width - 10, bounds.y + bounds.height - 30, { steps: 40 });
    await expect(page.getByRole("row", { name: /Hovered/ })).toContainText(/R\d+/);
    await repeat.hover();
    await expect(curve).toHaveCount(0);
    await expect(page.getByRole("rowheader", { name: /Hovered/ })).toContainText("—");
    await expect(markers).toHaveCount(1);
    await expect(hoverCell).toHaveText("—");
    await expect(idleHeading).toBeVisible();
    expect(await hoverColumn.boundingBox()).toEqual(initialColumn);
    const settled = await volumeCounter.innerText();
    // Keep the pointer still across several 100 ms cross-module hover intervals.
    await page.evaluate(async () => {
        const end = performance.now() + 500;
        while (performance.now() < end) await new Promise(requestAnimationFrame);
    });
    expect(await volumeCounter.innerText()).toBe(settled);
    expect(await counter.innerText()).toBe(start);
});

test("well picks respect dock visibility and remain independent of locked comparison", async ({ mount, page }) => {
    await mount(<InspectorDockHarness />);
    const details = page.getByRole("region", { name: "Wellbore details" });
    const first = page.getByRole("button", { name: "Pick A-4" });
    const second = page.getByRole("button", { name: "Pick B-5" });
    const comparison = page.getByRole("table").locator("..");
    const original = await comparison.boundingBox();
    await page.getByText("Preview R17").click();
    await page.keyboard.down("Control");
    await first.click();
    await expect(details).toContainText("A-4");
    await expect(details).toContainText("Production");
    await expect(details).toContainText("MD at pick");
    await expect(details).toContainText("End MD850 m");
    await expect(details).toContainText("Horizontal offset0 m");
    await expect(details).toContainText("Screens1");
    await expect(details).not.toContainText("Perforations");
    await expect(details).not.toContainText("TVD");
    await expect(page.getByText("Release Ctrl to resume")).toBeVisible();
    await expect(page.getByRole("cell", { name: "R17" })).toBeVisible();
    await expect(page.getByRole("cell", { name: "R0" })).toBeVisible();
    await page.keyboard.up("Control");
    const divider = page.getByRole("separator", { name: "Resize wellbore details" });
    await divider.press("ArrowLeft");
    await expect(divider).toHaveAttribute("aria-valuenow", "35");
    await page.getByRole("button", { name: "Inspector", exact: true }).click();
    await second.click();
    await expect(details).toHaveCount(0);
    await page.getByRole("button", { name: /Inspector.*B-5/ }).click();
    await page.getByRole("button", { name: "Hide Inspector" }).click();
    await first.click();
    await page.getByText("Show dock").click();
    await expect(details).toContainText("B-5");
    await page.getByRole("button", { name: "Dismiss wellbore" }).click();
    await expect(details).toHaveCount(0);
    expect(await comparison.boundingBox()).toEqual(original);
});

test("docked Inspector resizes on release and remembers its height across collapse", async ({ mount, page }) => {
    await mount(<InspectorDockHarness />);
    const grid = page.getByTestId("grid");
    const panel = page.getByRole("region", { name: "Inspector" });
    const handle = panel.getByRole("separator", { name: "Resize Inspector" });
    await expect(grid).toHaveCSS("height", "432px");
    await handle.hover();
    await page.mouse.down();
    await page.mouse.move(200, 390);
    await expect(grid).toHaveCSS("height", "432px");
    await page.mouse.up();
    await expect(grid).not.toHaveCSS("height", "432px");
    const resized = await grid.boundingBox();
    await panel.getByRole("button", { name: "Inspector", exact: true }).click();
    await expect(panel.getByText("A R0")).toBeVisible();
    await expect(panel.getByRole("table")).toHaveCount(0);
    await panel.getByRole("button", { name: /Inspector.*A R0/ }).click();
    expect(await grid.boundingBox()).toEqual(resized);
    await handle.press("ArrowUp");
    await expect(handle).toHaveAttribute("aria-valuenow", String(600 - (resized?.height ?? 0) + 16));
    await panel.getByRole("button", { name: "Hide Inspector" }).click();
    await expect(grid).toHaveCSS("height", "600px");
});

test("hover links in both directions without replacing the surface selection", async ({ mount, page }) => {
    await page.setViewportSize({ width: 540, height: 1200 });
    await mount(<LinkedMemberHarness />);
    const volume = page.getByTestId("volume");
    const series = page.getByTestId("series");
    const lines = series.locator(".scatterlayer .js-line");
    const markers = volume.locator(".scatterlayer .point");
    await expect(markers).toHaveCount(3);
    const inspector = page.getByTestId("inspector");
    await expect(volume.getByText("A", { exact: true })).toBeVisible();
    await expect(series.getByText("A", { exact: true })).toBeVisible();
    const details = inspector.getByRole("button", { name: "Sources and filters" });
    await expect(details).toHaveAttribute("aria-expanded", "false");
    await expect(inspector.getByText("(25.0%)")).toBeVisible();
    await expect(inspector.getByRole("row")).toHaveCount(4);
    expect(await inspector.getByRole("table").evaluate((table) => table.getBoundingClientRect().height)).toBeLessThan(
        150,
    );
    await details.click();
    await expect(inspector.getByRole("columnheader", { name: "Map layers" })).toBeVisible();
    await expect(inspector.getByRole("columnheader", { name: "Inplace Volumes" })).toBeVisible();
    await expect(inspector.getByRole("cell", { name: "VOLANTIS GP. Top" })).toBeVisible();
    await expect(inspector.getByText("simgrid")).toBeVisible();
    const selectedHeader = inspector.getByRole("rowheader", { name: "A", exact: true });
    const hoverHeader = inspector.getByRole("row", { name: /Hovered/ });
    await expect(selectedHeader).toBeVisible();
    await expect(hoverHeader).toContainText("—");
    await expect(inspector.getByRole("columnheader", { name: /FOPT Sm³/ })).toHaveCount(2);
    await expect(lines).toHaveCount(4);
    await expect(lines.nth(2)).toHaveCSS("stroke", "rgb(255, 255, 255)");
    await expect(lines.last()).toHaveCSS("stroke", "rgb(0, 0, 255)");
    await selectedHeader.hover();
    await expect(lines.last()).toHaveCSS("stroke-width", "5px");
    await inspector.getByRole("cell", { name: /10.*25.0%/ }).hover();
    await expect(lines.last()).toHaveCSS("stroke-width", "3px");
    const initialBounds = await selectedHeader.boundingBox();
    await series.locator(".scatterlayer .point").nth(2).hover({ force: true });
    await expect(markers).toHaveCount(4);
    await expect(hoverHeader).toContainText("R17");
    expect(await selectedHeader.boundingBox()).toEqual(initialBounds);
    await expect(hoverHeader.getByRole("cell")).toHaveText(["R17", /20.*75.0%/, "1", "—", "—", "—"]);
    const mean = page.getByRole("button", { name: "Show mean surface" });
    await page.keyboard.down("Control");
    const locked = inspector.getByRole("row", { name: /Locked/ });
    await expect(locked).toContainText("R17");
    await volume.locator(".scatterlayer .point").first().hover({ force: true });
    await locked.getByRole("rowheader").hover();
    await expect(locked).toContainText("R17");
    await expect(lines.last()).toHaveCSS("stroke-width", "5px");
    await selectedHeader.hover();
    await expect(locked).toContainText("R17");
    await expect(lines.last()).toHaveCSS("stroke-width", "3px");
    await expect(markers).toHaveCount(4);
    await page.keyboard.up("Control");
    await expect(hoverHeader).toContainText("—");
    await mean.hover();
    await expect(markers).toHaveCount(3);
    await expect(hoverHeader).toContainText("—");
    expect(await selectedHeader.boundingBox()).toEqual(initialBounds);
    await volume.locator(".scatterlayer .point").nth(1).hover({ force: true });
    await expect(lines).toHaveCount(5);
    await mean.click();
    await expect(markers).toHaveCount(2);
    await expect(page.getByText("A MEAN")).toBeVisible();
    await expect(inspector.getByRole("table")).toHaveCount(0);
    await expect(lines).toHaveCount(2);
});
