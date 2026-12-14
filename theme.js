(function () {
    const storageKey = "outfit-completer-theme";
    const storedTheme = window.localStorage.getItem(storageKey);
    const initialTheme = storedTheme === "light" ? "light" : "dark";
    document.documentElement.dataset.theme = initialTheme;
    const root = document.documentElement;
    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const finePointer = window.matchMedia("(pointer: fine)").matches;

    function updateAmbientVisibility() {
        root.dataset.ambientPaused = String(Boolean(document.hidden));
    }

    updateAmbientVisibility();
    document.addEventListener("visibilitychange", updateAmbientVisibility);

    if (!reducedMotion && finePointer) {
        let framePending = false;
        let pointerEvent;

        window.addEventListener("pointermove", function (event) {
            if (document.hidden) return;
            pointerEvent = event;
            if (framePending) return;

            framePending = true;
            window.requestAnimationFrame(function () {
                framePending = false;
                if (document.hidden) return;
                const offsetX = (pointerEvent.clientX / window.innerWidth - 0.5) * 160;
                const offsetY = (pointerEvent.clientY / window.innerHeight - 0.5) * 128;
                root.style.setProperty("--ambient-pointer-x", `${offsetX.toFixed(1)}px`);
                root.style.setProperty("--ambient-pointer-y", `${offsetY.toFixed(1)}px`);
                root.style.setProperty("--ambient-cursor-x", `${pointerEvent.clientX}px`);
                root.style.setProperty("--ambient-cursor-y", `${pointerEvent.clientY}px`);
            });
        }, { passive: true });

        window.addEventListener("pointerleave", function () {
            root.style.setProperty("--ambient-pointer-x", "0px");
            root.style.setProperty("--ambient-pointer-y", "0px");
            root.style.setProperty("--ambient-cursor-x", `${window.innerWidth / 2}px`);
            root.style.setProperty("--ambient-cursor-y", `${window.innerHeight / 2}px`);
        }, { passive: true });
    }

    function updateTheme(theme) {
        document.documentElement.dataset.theme = theme;
        window.localStorage.setItem(storageKey, theme);

        document.querySelectorAll("[data-theme-toggle]").forEach(function (button) {
            const nextTheme = theme === "dark" ? "light" : "dark";
            button.textContent = `${nextTheme === "light" ? "Light" : "Dark"} mode`;
            button.setAttribute("aria-label", `Switch to ${nextTheme} mode`);
            button.setAttribute("aria-pressed", String(theme === "light"));
        });

        const themeColor = document.querySelector('meta[name="theme-color"]');
        if (themeColor) {
            themeColor.content = theme === "dark" ? "#0a1020" : "#eef3ff";
        }
    }

    document.addEventListener("DOMContentLoaded", function () {
        updateTheme(initialTheme);
        document.querySelectorAll("[data-theme-toggle]").forEach(function (button) {
            button.addEventListener("click", function () {
                const nextTheme =
                    document.documentElement.dataset.theme === "dark" ? "light" : "dark";
                updateTheme(nextTheme);
            });
        });
    });
})();
