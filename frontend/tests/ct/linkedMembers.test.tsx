import { expect, test } from "@playwright/experimental-ct-react";

import { HoverLoadHarness, InspectorDockHarness, LinkedMemberHarness } from "./support/LinkedMemberHarness";

test("member and date hover do not redraw a dense WebGL plot", async ({ mount, page }) => {
    test.setTimeout(30000);
    await mount(<HoverLoadHarness />);
    const repeat = page.getByRole("button", { name: "Repeat hover" });
    const counter = page.getByTestId("series-renders");
    const volumeCounter = page.getByTestId("volume-renders");
    const markers = page.getByTestId("distribution").locator(".scatterlayer .point");
    await expect(markers).toHaveCount(1);
    await expect(counter).toHaveText(/\d+/);
    const start = await counter.innerText();
    await repeat.click();
    await expect(page.getByRole("columnheader", { name: /R17/ })).toBeVisible();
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
    await expect(page.getByRole("columnheader", { name: /R25/ })).toBeVisible();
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
    await expect(page.getByRole("columnheader", { name: /Hovered/ })).toContainText(/R\d+/);
    await repeat.hover();
    await expect(curve).toHaveCount(0);
    await expect(page.getByRole("columnheader", { name: /Hovered/ })).toContainText("—");
    await expect(markers).toHaveCount(1);
    const settled = await volumeCounter.innerText();
    // Keep the pointer still across several 100 ms cross-module hover intervals.
    await page.evaluate(async () => {
        const end = performance.now() + 500;
        while (performance.now() < end) await new Promise(requestAnimationFrame);
    });
    expect(await volumeCounter.innerText()).toBe(settled);
    expect(await counter.innerText()).toBe(start);
});

test("docked Inspector resizes on release and remembers its height across collapse", async ({ mount, page }) => {
    await mount(<InspectorDockHarness />);
    const grid = page.getByTestId("grid");
    const panel = page.getByRole("region", { name: "Inspector" });
    const handle = panel.getByRole("separator");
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
    await expect(inspector.getByRole("cell", { name: "VOLANTIS GP. Top" })).toBeVisible();
    await expect(inspector.getByText("simgrid")).toBeVisible();
    const selectedHeader = inspector.getByRole("columnheader", { name: /A R0/ });
    const hoverHeader = inspector.getByRole("columnheader", { name: /Hovered/ });
    await expect(selectedHeader).toBeVisible();
    await expect(hoverHeader).toContainText("—");
    await expect(inspector.getByText("0 Sm³", { exact: true })).toBeVisible();
    await expect(lines).toHaveCount(4);
    await expect(lines.nth(2)).toHaveCSS("stroke", "rgb(255, 255, 255)");
    await expect(lines.last()).toHaveCSS("stroke", "rgb(0, 0, 255)");
    await selectedHeader.hover();
    await expect(lines.last()).toHaveCSS("stroke-width", "5px");
    await inspector.getByRole("cell", { name: /10 Sm³/ }).hover();
    await expect(lines.last()).toHaveCSS("stroke-width", "3px");
    const initialBounds = await selectedHeader.boundingBox();
    await series.locator(".scatterlayer .point").nth(2).hover({ force: true });
    await expect(markers).toHaveCount(4);
    await expect(hoverHeader).toContainText("R17");
    expect(await selectedHeader.boundingBox()).toEqual(initialBounds);
    await expect(inspector.getByRole("row", { name: /STOIIP.*10 Sm³/ }).getByRole("cell")).toContainText([
        /10 Sm³.*25.0%/,
        /20 Sm³.*75.0%/,
    ]);
    await expect(inspector.getByRole("row", { name: /Surface/ }).getByRole("cell")).toHaveText([
        "VOLANTIS GP. Top",
        "—",
    ]);
    const mean = page.getByRole("button", { name: "Show mean surface" });
    await page.keyboard.down("Control");
    const locked = inspector.getByRole("columnheader", { name: /Locked/ });
    await expect(locked).toContainText("R17");
    await volume.locator(".scatterlayer .point").first().hover({ force: true });
    await locked.hover();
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
    await expect(inspector.getByText("Displayed")).toHaveCount(0);
    await expect(lines).toHaveCount(2);
});
