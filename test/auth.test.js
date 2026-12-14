process.env.NODE_ENV = "test";
process.env.SESSION_SECRET =
    "test-session-secret-that-is-never-used-outside-tests";

const test = require("node:test");
const assert = require("node:assert/strict");
const { ObjectId } = require("mongodb");
const session = require("express-session");
const { createApp } = require("../server");

class FakeCollection {
    constructor(documents = []) {
        this.documents = documents;
    }

    async createIndex() {
        return "email_1";
    }

    async findOne(query) {
        return this.documents.find(document => matches(document, query)) || null;
    }

    find(query) {
        const collection = this;
        return {
            sort() {
                return this;
            },
            async toArray() {
                return collection.documents
                    .filter(document => matches(document, query))
                    .map(document => ({ ...document }));
            }
        };
    }

    async insertOne(document) {
        if (document.email && this.documents.some(item => item.email === document.email)) {
            const error = new Error("Duplicate email");
            error.code = 11000;
            throw error;
        }

        const insertedId = new ObjectId();
        this.documents.push({ ...document, _id: insertedId });
        return { insertedId };
    }

    async updateOne(query, update) {
        const document = this.documents.find(item => matches(item, query));
        if (!document) return { matchedCount: 0 };
        Object.assign(document, update.$set);
        return { matchedCount: 1 };
    }

    async deleteOne(query) {
        const index = this.documents.findIndex(item => matches(item, query));
        if (index < 0) return { deletedCount: 0 };
        this.documents.splice(index, 1);
        return { deletedCount: 1 };
    }
}

function matches(document, query) {
    return Object.entries(query).every(([key, value]) => {
        if (document[key] instanceof ObjectId || value instanceof ObjectId) {
            return String(document[key]) === String(value);
        }
        return document[key] === value;
    });
}

function makeDatabase() {
    return {
        users: new FakeCollection(),
        clothingItems: new FakeCollection([
            {
                _id: new ObjectId(),
                name: "Unassigned vintage jacket",
                category: "top",
                colour: "blue"
            }
        ]),
        outfits: new FakeCollection([
            {
                _id: new ObjectId(),
                name: "Unassigned look",
                occasion: "Everyday",
                top: "Legacy top",
                bottom: "Legacy pants",
                shoes: "Legacy shoes"
            }
        ])
    };
}

async function createClient(database, appOptions = {}) {
    const app = createApp({
        ...appOptions,
        getCollection: async name => database[name],
        sessionSecret: process.env.SESSION_SECRET,
        sessionStore: new session.MemoryStore(),
        secureCookies: false
    });
    const server = app.listen(0, "127.0.0.1");
    await new Promise(resolve => server.once("listening", resolve));
    const address = server.address();
    const baseUrl = `http://127.0.0.1:${address.port}`;
    let cookie = "";
    let csrfToken = "";

    function updateCookie(response) {
        const setCookie = response.headers.get("set-cookie");
        if (!setCookie) return;
        cookie = setCookie.startsWith("outfit.sid=;")
            ? ""
            : setCookie.split(";")[0];
    }

    async function getCsrfToken() {
        if (csrfToken) return csrfToken;
        const response = await fetch(`${baseUrl}/api/auth/csrf`, {
            headers: cookie ? { Cookie: cookie } : {}
        });
        updateCookie(response);
        const data = await response.json();
        csrfToken = data.csrfToken;
        return csrfToken;
    }

    async function request(url, options = {}) {
        const method = String(options.method || "GET").toUpperCase();
        const headers = new Headers(options.headers || {});
        if (["POST", "PUT", "PATCH", "DELETE"].includes(method)) {
            headers.set("X-CSRF-Token", await getCsrfToken());
        }
        if (cookie) headers.set("Cookie", cookie);

        const response = await fetch(`${baseUrl}${url}`, {
            ...options,
            method,
            headers
        });
        updateCookie(response);
        const data = await response.json();
        if (data.csrfToken) csrfToken = data.csrfToken;
        if (url === "/api/auth/logout" && response.ok) csrfToken = "";
        return { response, data };
    }

    return {
        baseUrl,
        request,
        async close() {
            server.closeAllConnections();
            await new Promise(resolve => server.close(resolve));
        }
    };
}

async function register(client, email, password = "lavender-dress-2026") {
    return client.request("/api/auth/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password })
    });
}

test("the dedicated account page and shared auth scripts are served", async function (t) {
    const client = await createClient(makeDatabase());
    t.after(() => client.close());

    const accountPage = await fetch(`${client.baseUrl}/account?view=settings`);
    const accountHtml = await accountPage.text();
    assert.equal(accountPage.status, 200);
    assert.match(accountPage.headers.get("content-type"), /text\/html/);
    assert.match(accountHtml, /id="accountForm"/);
    assert.match(accountHtml, /class="ambient-background"/);
    assert.match(accountHtml, /data-theme-toggle/);
    assert.match(accountHtml, /src="\/theme\.js"/);
    assert.match(accountHtml, /src="\/auth-client\.js"/);
    assert.match(accountHtml, /src="\/account\.js"/);

    const homePage = await fetch(`${client.baseUrl}/`);
    const homeHtml = await homePage.text();
    assert.equal(homePage.status, 200);
    assert.match(homeHtml, /id="accountDropdown"/);
    assert.match(homeHtml, /class="ambient-background"/);
    assert.match(homeHtml, /data-theme-toggle/);
    assert.match(homeHtml, /Your Collection/);
    assert.match(homeHtml, /My Collection/);
    assert.doesNotMatch(homeHtml, /fashion-collage/);

    for (const asset of ["/account.js", "/auth-client.js", "/theme.js"]) {
        const response = await fetch(`${client.baseUrl}${asset}`);
        assert.equal(response.status, 200);
        assert.match(response.headers.get("content-type"), /javascript/);
    }
});

test("registration stores a scrypt hash and never returns password data", async function (t) {
    const database = makeDatabase();
    const client = await createClient(database);
    t.after(() => client.close());

    const { response, data } = await register(client, "  Style@Example.com  ");
    const storedUser = database.users.documents[0];

    assert.equal(response.status, 201);
    assert.deepEqual(data.user, { email: "style@example.com" });
    assert.equal(data.password, undefined);
    assert.equal(data.passwordHash, undefined);
    assert.match(response.headers.get("set-cookie"), /HttpOnly/i);
    assert.match(response.headers.get("set-cookie"), /SameSite=Lax/i);
    assert.match(storedUser.passwordHash, /^scrypt\$[a-f0-9]{32}\$[a-f0-9]{128}$/);
    assert.notEqual(storedUser.passwordHash, "lavender-dress-2026");

    const duplicate = await register(client, "style@example.com");
    assert.equal(duplicate.response.status, 409);
});

test("login checks the password and logout destroys the server session", async function (t) {
    const database = makeDatabase();
    const client = await createClient(database);
    t.after(() => client.close());

    await register(client, "login@example.com");
    await client.request("/api/auth/logout", { method: "POST" });

    const invalid = await client.request("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
            email: "login@example.com",
            password: "incorrect-password"
        })
    });
    assert.equal(invalid.response.status, 401);

    const valid = await client.request("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
            email: "LOGIN@example.com",
            password: "lavender-dress-2026"
        })
    });
    assert.equal(valid.response.status, 200);
    assert.equal(valid.data.user.email, "login@example.com");

    const logout = await client.request("/api/auth/logout", { method: "POST" });
    assert.equal(logout.response.status, 200);
    assert.match(logout.response.headers.get("set-cookie"), /outfit\.sid=/);
    const currentUser = await client.request("/api/auth/me");
    assert.equal(currentUser.data.authenticated, false);
});

test("collection routes isolate owners and leave legacy documents unassigned", async function (t) {
    const database = makeDatabase();
    const alice = await createClient(database);
    const bob = await createClient(database);
    t.after(async () => {
        await Promise.all([alice.close(), bob.close()]);
    });

    const unauthenticated = await alice.request("/api/clothing");
    assert.equal(unauthenticated.response.status, 401);
    const unauthenticatedOutfits = await alice.request("/api/outfits");
    assert.equal(unauthenticatedOutfits.response.status, 401);

    await register(alice, "alice@example.com");
    await register(bob, "bob@example.com");

    const createdItem = await alice.request("/api/clothing", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
            name: "Lilac cardigan",
            category: "top",
            colour: "lilac"
        })
    });
    assert.equal(createdItem.response.status, 201);

    const createdOutfit = await alice.request("/api/outfits", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
            name: "Soft lavender",
            top: "Cardigan",
            bottom: "Jeans",
            shoes: "Sneakers"
        })
    });
    assert.equal(createdOutfit.response.status, 201);

    const aliceItems = await alice.request("/api/clothing");
    const bobItems = await bob.request("/api/clothing");
    const aliceOutfits = await alice.request("/api/outfits");
    const bobOutfits = await bob.request("/api/outfits");
    assert.deepEqual(aliceItems.data.items.map(item => item.name), ["Lilac cardigan"]);
    assert.deepEqual(bobItems.data.items, []);
    assert.deepEqual(aliceOutfits.data.outfits.map(outfit => outfit.name), ["Soft lavender"]);
    assert.deepEqual(bobOutfits.data.outfits, []);

    const itemId = createdItem.data.item._id;
    const outfitId = createdOutfit.data.outfit._id;
    const itemUpdate = await bob.request(`/api/clothing/${itemId}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
            name: "Changed by Bob",
            category: "top",
            colour: "red"
        })
    });
    const outfitDelete = await bob.request(`/api/outfits/${outfitId}`, {
        method: "DELETE"
    });
    const itemDelete = await bob.request(`/api/clothing/${itemId}`, {
        method: "DELETE"
    });
    const outfitUpdate = await bob.request(`/api/outfits/${outfitId}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
            name: "Changed by Bob",
            top: "Changed",
            bottom: "Changed",
            shoes: "Changed"
        })
    });
    assert.equal(itemUpdate.response.status, 404);
    assert.equal(itemDelete.response.status, 404);
    assert.equal(outfitUpdate.response.status, 404);
    assert.equal(outfitDelete.response.status, 404);

    const legacyItem = database.clothingItems.documents.find(item => !item.userId);
    const legacyOutfit = database.outfits.documents.find(item => !item.userId);
    assert.equal(legacyItem.name, "Unassigned vintage jacket");
    assert.equal(legacyOutfit.name, "Unassigned look");
    assert.equal(database.clothingItems.documents.find(item => String(item._id) === itemId).name, "Lilac cardigan");
    assert.equal(database.outfits.documents.find(item => String(item._id) === outfitId).name, "Soft lavender");
});

test("AI styling receives only the logged-in user's wardrobe", async function (t) {
    const originalApiKey = process.env.OPENAI_API_KEY;
    process.env.OPENAI_API_KEY = "test-key-not-used-for-network";
    t.after(() => {
        if (originalApiKey === undefined) delete process.env.OPENAI_API_KEY;
        else process.env.OPENAI_API_KEY = originalApiKey;
    });

    const database = makeDatabase();
    let wardrobeSentToAi = [];
    const openaiClient = {
        responses: {
            async create(request) {
                wardrobeSentToAi = JSON.parse(request.input).wardrobe;
                const byCategory = Object.fromEntries(
                    wardrobeSentToAi.map(item => [item.category, item.id])
                );
                const recommendation = {
                    name: "A personal look",
                    topId: byCategory.top,
                    bottomId: byCategory.bottom,
                    shoesId: byCategory.shoes,
                    reason: "A balanced everyday outfit."
                };
                return {
                    output_text: JSON.stringify({
                        recommendations: [
                            recommendation,
                            recommendation,
                            recommendation
                        ]
                    })
                };
            }
        }
    };
    const alice = await createClient(database, { openaiClient });
    const bob = await createClient(database);
    t.after(async () => {
        await Promise.all([alice.close(), bob.close()]);
    });

    const unauthenticated = await alice.request("/api/ai-outfits", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ occasion: "casual", style: "minimal" })
    });
    assert.equal(unauthenticated.response.status, 401);

    await register(alice, "stylist-alice@example.com");
    await register(bob, "stylist-bob@example.com");

    async function addCompleteWardrobe(client, suffix) {
        for (const [category, colour] of [
            ["top", "lavender"],
            ["bottom", "blue"],
            ["shoes", "white"]
        ]) {
            const result = await client.request("/api/clothing", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    name: `${suffix} ${category}`,
                    category,
                    colour
                })
            });
            assert.equal(result.response.status, 201);
        }
    }

    await addCompleteWardrobe(alice, "Alice");
    await addCompleteWardrobe(bob, "Bob");

    const result = await alice.request("/api/ai-outfits", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ occasion: "casual", style: "minimal" })
    });

    assert.equal(result.response.status, 200);
    assert.deepEqual(
        wardrobeSentToAi.map(item => item.name).sort(),
        ["Alice bottom", "Alice shoes", "Alice top"]
    );
    assert.equal(wardrobeSentToAi.some(item => item.name.startsWith("Bob")), false);
});

test("state-changing requests require a session CSRF token", async function (t) {
    const client = await createClient(makeDatabase());
    t.after(() => client.close());

    const response = await fetch(`${client.baseUrl || ""}/api/auth/register`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: "csrf@example.com", password: "lavender-dress-2026" })
    });
    assert.equal(response.status, 403);
});

test("API routes return JSON for missing endpoints and malformed request bodies", async function (t) {
    const client = await createClient(makeDatabase());
    t.after(() => client.close());

    const missing = await client.request("/api/auth/not-a-route");
    assert.equal(missing.response.status, 404);
    assert.match(missing.response.headers.get("content-type"), /application\/json/i);
    assert.equal(missing.data.success, false);

    const malformed = await fetch(`${client.baseUrl}/api/auth/register`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: "{"
    });
    assert.equal(malformed.status, 400);
    assert.match(malformed.headers.get("content-type"), /application\/json/i);
    assert.deepEqual(await malformed.json(), {
        success: false,
        message: "Invalid API request body."
    });
});
