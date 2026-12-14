(function (global) {
    let csrfToken = "";

    async function readJson(response) {
        const contentType = response.headers.get("content-type") || "";
        if (!contentType.toLowerCase().includes("application/json")) {
            if (response.status === 404) {
                throw new Error(
                    "The account API was not found. Restart the updated Outfit Completer server and try again."
                );
            }
            throw new Error(
                `The server returned a page instead of JSON (HTTP ${response.status}). Check that the updated backend is running.`
            );
        }

        try {
            return await response.json();
        } catch {
            throw new Error("The server returned invalid JSON. Please try again or check the backend logs.");
        }
    }

    async function ensureCsrfToken() {
        if (csrfToken) return csrfToken;

        const response = await fetch("/api/auth/csrf");
        const data = await readJson(response);
        if (!response.ok || !data.success || !data.csrfToken) {
            throw new Error(data.message || "Could not start a secure session.");
        }

        csrfToken = data.csrfToken;
        return csrfToken;
    }

    async function request(url, options = {}) {
        const method = String(options.method || "GET").toUpperCase();
        const headers = new Headers(options.headers || {});
        if (["POST", "PUT", "PATCH", "DELETE"].includes(method)) {
            headers.set("X-CSRF-Token", await ensureCsrfToken());
        }

        return fetch(url, { ...options, headers });
    }

    async function getSession() {
        const response = await fetch("/api/auth/me");
        const data = await readJson(response);
        if (!response.ok || !data.success) {
            throw new Error(data.message || "Could not check the current session.");
        }
        return data;
    }

    global.OutfitAuth = Object.freeze({
        clearCsrfToken: function () {
            csrfToken = "";
        },
        getSession,
        readJson,
        request,
        setCsrfToken: function (token) {
            csrfToken = typeof token === "string" ? token : "";
        }
    });
})(window);
