const ALLOWED_OCCASIONS = new Set([
    "college",
    "casual",
    "date night",
    "formal"
]);

const ALLOWED_STYLES = new Set([
    "streetwear",
    "minimal",
    "smart casual",
    "comfortable"
]);

function isValidStylingPreferences(occasion, style) {
    return ALLOWED_OCCASIONS.has(occasion) && ALLOWED_STYLES.has(style);
}

function getMissingWardrobeCategories(wardrobe) {
    const categories = new Set(
        wardrobe.map(function (item) {
            return String(item.category || "").toLowerCase();
        })
    );

    return ["top", "bottom", "shoes"].filter(function (category) {
        return !categories.has(category);
    });
}

function classifyOpenAiError(error) {
    const apiError = error && typeof error === "object" &&
        error.error && typeof error.error === "object"
        ? error.error
        : {};
    const code = error && (error.code || apiError.code);
    const type = error && (error.type || apiError.type);

    if (
        code === "credit_balance_exhausted" ||
        code === "insufficient_quota" ||
        code === "billing_hard_limit_reached" ||
        type === "insufficient_quota"
    ) {
        return {
            status: 429,
            code: "OPENAI_CREDITS_EXHAUSTED",
            message: "The OpenAI API account has no remaining credits. Add API credits, then try again."
        };
    }

    if (error && (error.status === 401 || error.status === 403)) {
        return {
            status: 502,
            code: "OPENAI_AUTH_ERROR",
            message: "OpenAI rejected the server credentials. Check the backend API key and project access."
        };
    }

    if (error && error.status === 429) {
        return {
            status: 429,
            code: "OPENAI_RATE_LIMITED",
            message: "OpenAI is temporarily rate-limiting requests. Wait a moment and try again."
        };
    }

    if (error && error.status >= 500) {
        return {
            status: 503,
            code: "OPENAI_UNAVAILABLE",
            message: "OpenAI is temporarily unavailable. Please try again shortly."
        };
    }

    if (error && error.status === 400) {
        return {
            status: 502,
            code: "OPENAI_REQUEST_REJECTED",
            message: "OpenAI rejected the outfit request. Check the server model and response-format configuration."
        };
    }

    return {
        status: 503,
        code: "OPENAI_CONNECTION_ERROR",
        message: "Could not connect to OpenAI. Check the server connection and try again."
    };
}

function buildValidatedRecommendations(recommendations, wardrobe) {
    if (!Array.isArray(recommendations) || recommendations.length !== 3) {
        throw new Error("The AI response must contain exactly three recommendations.");
    }

    const wardrobeById = new Map(
        wardrobe.map(function (item) {
            return [String(item._id), item];
        })
    );

    function getWardrobeItem(id, expectedCategory) {
        if (typeof id !== "string" || !id.trim()) {
            throw new Error(`The AI response is missing a ${expectedCategory} item ID.`);
        }

        const item = wardrobeById.get(id.trim());
        if (!item || String(item.category || "").toLowerCase() !== expectedCategory) {
            throw new Error(`The AI response contains an invalid ${expectedCategory} item.`);
        }

        return {
            id: String(item._id),
            name: item.name,
            category: expectedCategory,
            colour: item.colour || "",
            brand: item.brand || "",
            imageUrl: item.imageUrl || ""
        };
    }

    return recommendations.map(function (recommendation) {
        if (!recommendation || typeof recommendation !== "object") {
            throw new Error("The AI response contains an invalid recommendation.");
        }

        const name = typeof recommendation.name === "string"
            ? recommendation.name.trim()
            : "";
        const reason = typeof recommendation.reason === "string"
            ? recommendation.reason.trim()
            : "";

        if (!name || !reason) {
            throw new Error("The AI response is missing an outfit name or explanation.");
        }

        return {
            name,
            top: getWardrobeItem(recommendation.topId, "top"),
            bottom: getWardrobeItem(recommendation.bottomId, "bottom"),
            shoes: getWardrobeItem(recommendation.shoesId, "shoes"),
            reason
        };
    });
}

module.exports = {
    buildValidatedRecommendations,
    classifyOpenAiError,
    getMissingWardrobeCategories,
    isValidStylingPreferences
};
