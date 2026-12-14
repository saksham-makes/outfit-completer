const test = require("node:test");
const assert = require("node:assert/strict");
const {
    buildValidatedRecommendations,
    classifyOpenAiError,
    getMissingWardrobeCategories,
    isValidStylingPreferences
} = require("../ai-outfit-utils");

const wardrobe = [
    { _id: "top-1", name: "White shirt", category: "top", colour: "white" },
    { _id: "bottom-1", name: "Black jeans", category: "bottom", colour: "black" },
    { _id: "shoes-1", name: "White sneakers", category: "shoes", colour: "white" }
];

function recommendation(overrides = {}) {
    return {
        name: "Everyday classic",
        topId: "top-1",
        bottomId: "bottom-1",
        shoesId: "shoes-1",
        reason: "The neutral colours work well together.",
        ...overrides
    };
}

test("accepts only the supported occasion and style values", function () {
    assert.equal(isValidStylingPreferences("date night", "smart casual"), true);
    assert.equal(isValidStylingPreferences("wedding", "smart casual"), false);
    assert.equal(isValidStylingPreferences("casual", "bohemian"), false);
});

test("reports wardrobe categories needed for complete outfits", function () {
    assert.deepEqual(getMissingWardrobeCategories(wardrobe), []);
    assert.deepEqual(
        getMissingWardrobeCategories([{ category: "top" }]),
        ["bottom", "shoes"]
    );
});

test("resolves recommendations to canonical wardrobe items by ID", function () {
    const result = buildValidatedRecommendations(
        [recommendation(), recommendation(), recommendation()],
        wardrobe
    );

    assert.equal(result.length, 3);
    assert.deepEqual(result[0].top, {
        id: "top-1",
        name: "White shirt",
        category: "top",
        colour: "white",
        brand: "",
        imageUrl: ""
    });
});

test("rejects recommendations with IDs missing from the wardrobe", function () {
    assert.throws(
        function () {
            buildValidatedRecommendations(
                [
                    recommendation({ topId: "not-in-the-wardrobe" }),
                    recommendation(),
                    recommendation()
                ],
                wardrobe
            );
        },
        /invalid top item/
    );
});

test("rejects IDs that resolve to the wrong clothing category", function () {
    assert.throws(
        function () {
            buildValidatedRecommendations(
                [recommendation({ bottomId: "shoes-1" }), recommendation(), recommendation()],
                wardrobe
            );
        },
        /invalid bottom item/
    );
});

test("rejects responses that do not contain exactly three recommendations", function () {
    assert.throws(
        function () {
            buildValidatedRecommendations([recommendation(), recommendation()], wardrobe);
        },
        /exactly three/
    );
});

test("classifies exhausted OpenAI credits with an actionable message", function () {
    const result = classifyOpenAiError({
        status: 429,
        code: "credit_balance_exhausted",
        type: "insufficient_quota"
    });

    assert.equal(result.code, "OPENAI_CREDITS_EXHAUSTED");
    assert.match(result.message, /no remaining credits/i);
});

test("distinguishes OpenAI rate limits from exhausted credits", function () {
    const result = classifyOpenAiError({
        status: 429,
        code: "rate_limit_exceeded",
        type: "requests"
    });

    assert.equal(result.code, "OPENAI_RATE_LIMITED");
    assert.match(result.message, /rate-limiting/i);
});

test("reports OpenAI credential errors without disclosing configuration", function () {
    const result = classifyOpenAiError({ status: 401 });

    assert.equal(result.code, "OPENAI_AUTH_ERROR");
    assert.match(result.message, /server credentials/i);
    assert.doesNotMatch(result.message, /sk-/i);
});
