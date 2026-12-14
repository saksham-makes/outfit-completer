const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const themeScript = fs.readFileSync(path.join(__dirname, "..", "theme.js"), "utf8");

function createThemePage(storage, options = {}) {
    const listeners = {};
    const windowListeners = {};
    const attributes = {};
    const themeColor = { content: "" };
    const customProperties = {};
    const toggle = {
        textContent: "",
        setAttribute(name, value) {
            attributes[name] = value;
        },
        addEventListener(name, callback) {
            listeners[`toggle:${name}`] = callback;
        }
    };
    const document = {
        hidden: Boolean(options.hidden),
        documentElement: {
            dataset: {},
            style: {
                setProperty(name, value) {
                    customProperties[name] = value;
                }
            }
        },
        addEventListener(name, callback) {
            listeners[name] = callback;
        },
        querySelectorAll(selector) {
            assert.equal(selector, "[data-theme-toggle]");
            return [toggle];
        },
        querySelector(selector) {
            assert.equal(selector, 'meta[name="theme-color"]');
            return themeColor;
        }
    };
    const window = {
        innerWidth: 1000,
        innerHeight: 800,
        localStorage: {
            getItem(key) {
                return storage.get(key) || null;
            },
            setItem(key, value) {
                storage.set(key, value);
            }
        },
        matchMedia(query) {
            return {
                matches: query.includes("prefers-reduced-motion")
                    ? Boolean(options.reducedMotion)
                    : options.finePointer !== false
            };
        },
        addEventListener(name, callback) {
            windowListeners[name] = callback;
        },
        requestAnimationFrame(callback) {
            callback();
        }
    };

    vm.runInNewContext(themeScript, { document, window });

    return {
        attributes,
        document,
        themeColor,
        toggle,
        customProperties,
        dispatch(name) {
            listeners[name]();
        },
        dispatchWindow(name, event) {
            if (windowListeners[name]) windowListeners[name](event);
        },
        hasWindowListener(name) {
            return Boolean(windowListeners[name]);
        }
    };
}

test("theme defaults to dark and persists toggles across pages", function () {
    const storage = new Map();
    const firstPage = createThemePage(storage);

    assert.equal(firstPage.document.documentElement.dataset.theme, "dark");
    assert.equal(firstPage.document.documentElement.dataset.ambientPaused, "false");
    firstPage.dispatch("DOMContentLoaded");
    assert.equal(firstPage.toggle.textContent, "Light mode");
    assert.equal(firstPage.attributes["aria-label"], "Switch to light mode");

    firstPage.dispatchWindow("pointermove", { clientX: 1000, clientY: 0 });
    assert.equal(firstPage.customProperties["--ambient-pointer-x"], "80.0px");
    assert.equal(firstPage.customProperties["--ambient-pointer-y"], "-64.0px");
    assert.equal(firstPage.customProperties["--ambient-cursor-x"], "1000px");
    assert.equal(firstPage.customProperties["--ambient-cursor-y"], "0px");

    firstPage.dispatch("toggle:click");
    assert.equal(firstPage.document.documentElement.dataset.theme, "light");
    assert.equal(firstPage.toggle.textContent, "Dark mode");
    assert.equal(storage.get("outfit-completer-theme"), "light");

    const nextPage = createThemePage(storage);
    assert.equal(nextPage.document.documentElement.dataset.theme, "light");
    nextPage.dispatch("DOMContentLoaded");
    assert.equal(nextPage.toggle.textContent, "Dark mode");

    nextPage.dispatch("toggle:click");
    assert.equal(nextPage.document.documentElement.dataset.theme, "dark");
    assert.equal(storage.get("outfit-completer-theme"), "dark");

    const mobilePage = createThemePage(storage, { finePointer: false });
    assert.equal(mobilePage.hasWindowListener("pointermove"), false);

    const reducedMotionPage = createThemePage(storage, { reducedMotion: true });
    assert.equal(reducedMotionPage.hasWindowListener("pointermove"), false);

    firstPage.document.hidden = true;
    firstPage.dispatch("visibilitychange");
    assert.equal(firstPage.document.documentElement.dataset.ambientPaused, "true");
    firstPage.document.hidden = false;
    firstPage.dispatch("visibilitychange");
    assert.equal(firstPage.document.documentElement.dataset.ambientPaused, "false");

    const hiddenPage = createThemePage(storage, { hidden: true });
    hiddenPage.dispatchWindow("pointermove", { clientX: 1000, clientY: 0 });
    assert.deepEqual(hiddenPage.customProperties, {});
});
