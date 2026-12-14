process.env.NODE_ENV = "test";
process.env.MONGODB_URI = "mongodb://127.0.0.1:27017/session-store-test";
process.env.SESSION_SECRET = "test-session-secret-that-is-never-used-outside-tests";

const test = require("node:test");
const assert = require("node:assert/strict");
const session = require("express-session");
const { MongoClient } = require("mongodb");
const { MongoStore } = require("connect-mongo");
const { createApp } = require("../server");

test("MongoStore reuses the app MongoClient instead of opening a separate connection", async function () {
    const originalConnect = MongoClient.prototype.connect;
    const originalCreate = MongoStore.create;
    let connectCalls = 0;
    let connectedClient;
    let storeOptions;

    MongoClient.prototype.connect = function () {
        connectCalls += 1;
        connectedClient = this;
        return Promise.resolve(this);
    };
    MongoStore.create = function (options) {
        storeOptions = options;
        return new session.MemoryStore();
    };

    try {
        createApp();

        assert.ok(storeOptions);
        assert.equal(storeOptions.mongoUrl, undefined);
        assert.equal(storeOptions.collectionName, "sessions");
        assert.strictEqual(await storeOptions.clientPromise, connectedClient);
        assert.equal(connectCalls, 1);
    } finally {
        MongoClient.prototype.connect = originalConnect;
        MongoStore.create = originalCreate;
    }
});
