const accountForm = document.getElementById("accountForm");
const accountEmail = document.getElementById("accountEmail");
const accountPassword = document.getElementById("accountPassword");
const accountMessage = document.getElementById("accountMessage");
const accountSubmitButton = document.getElementById("accountSubmitButton");
const accountModeSwitch = document.getElementById("accountModeSwitch");
const accountSettings = document.getElementById("accountSettings");
const accountSignedIn = document.getElementById("accountSignedIn");
const settingsMessage = document.getElementById("settingsMessage");
const settingsLogoutButton = document.getElementById("settingsLogoutButton");

let accountMode = "login";

function setAccountMode(mode) {
    accountMode = mode;
    const registering = mode === "register";
    document.getElementById("accountHeading").textContent = registering
        ? "Create your account"
        : "Welcome back";
    document.getElementById("accountIntro").textContent = registering
        ? "Start building your personal collection."
        : "Sign in to continue to your collection.";
    accountSubmitButton.textContent = registering
        ? "Create Account"
        : "Sign In";
    accountModeSwitch.textContent = registering
        ? "Already have an account? Sign in"
        : "New here? Create an account";
    accountPassword.autocomplete = registering ? "new-password" : "current-password";
    accountPassword.minLength = registering ? 10 : 1;
    document.getElementById("accountPasswordHint").hidden = !registering;
    accountMessage.textContent = "";
    accountMessage.classList.remove("is-error");
}

function getReturnLocation() {
    const params = new URLSearchParams(window.location.search);
    const returnTo = params.get("returnTo");
    if (returnTo === "settings") return "/account?view=settings";
    if (["outfit-studio", "my-wardrobe", "saved-outfits"].includes(returnTo)) {
        return `/#${returnTo}`;
    }
    return "/";
}

async function submitAccountForm(event) {
    event.preventDefault();
    if (accountSubmitButton.disabled) return;

    accountSubmitButton.disabled = true;
    accountMessage.classList.remove("is-error");
    accountMessage.textContent = accountMode === "register"
        ? "Creating your account..."
        : "Signing you in...";

    try {
        const response = await window.OutfitAuth.request(
            accountMode === "register" ? "/api/auth/register" : "/api/auth/login",
            {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    email: accountEmail.value.trim(),
                    password: accountPassword.value
                })
            }
        );
        const data = await window.OutfitAuth.readJson(response);
        if (!response.ok || !data.success) {
            throw new Error(data.message || "Could not authenticate.");
        }

        window.OutfitAuth.setCsrfToken(data.csrfToken);
        window.location.assign(getReturnLocation());
    } catch (error) {
        console.error("Account request failed:", error);
        accountMessage.classList.add("is-error");
        accountMessage.textContent = error.message || "Could not authenticate. Please try again.";
    } finally {
        accountSubmitButton.disabled = false;
    }
}

async function logOutFromSettings() {
    settingsLogoutButton.disabled = true;
    settingsMessage.textContent = "";
    settingsMessage.classList.remove("is-error");

    try {
        const response = await window.OutfitAuth.request("/api/auth/logout", { method: "POST" });
        const data = await window.OutfitAuth.readJson(response);
        if (!response.ok || !data.success) {
            throw new Error(data.message || "Could not log out.");
        }

        window.OutfitAuth.clearCsrfToken();
        window.location.assign("/");
    } catch (error) {
        console.error("Logout failed:", error);
        settingsMessage.classList.add("is-error");
        settingsMessage.textContent = error.message || "Could not log out. Please try again.";
    } finally {
        settingsLogoutButton.disabled = false;
    }
}

async function initializeAccountPage() {
    const params = new URLSearchParams(window.location.search);
    const view = params.get("view");
    const requestedMode = view === "register" ? "register" : "login";

    if (view === "settings") {
        document.getElementById("accountEyebrow").textContent = "YOUR ACCOUNT";
        document.getElementById("accountHeading").textContent = "Account Settings";
        document.getElementById("accountIntro").textContent =
            "Manage your signed-in account.";
        accountForm.hidden = true;
        accountModeSwitch.hidden = true;
        accountSignedIn.hidden = true;
        accountSettings.hidden = false;
    } else {
        setAccountMode(requestedMode);
    }

    try {
        const data = await window.OutfitAuth.getSession();
        if (data.authenticated) {
            if (view === "settings") {
                document.getElementById("settingsEmail").textContent = data.user.email;
                return;
            }

            accountForm.hidden = true;
            accountModeSwitch.hidden = true;
            accountSignedIn.hidden = false;
            document.getElementById("accountHeading").textContent = "Welcome back.";
            document.getElementById("accountIntro").textContent = "Your account is ready.";
            document.getElementById("signedInEmail").textContent = data.user.email;
            return;
        }

        if (view === "settings") {
            window.location.replace("/account?view=login&returnTo=settings");
            return;
        }
    } catch (error) {
        console.error("Session check failed:", error);
        const status = view === "settings" ? settingsMessage : accountMessage;
        status.classList.add("is-error");
        status.textContent =
            error.message || "Could not check your session. Please try again.";
    }
}

accountModeSwitch.addEventListener("click", function () {
    setAccountMode(accountMode === "register" ? "login" : "register");
});
accountForm.addEventListener("submit", submitAccountForm);
settingsLogoutButton.addEventListener("click", logOutFromSettings);
initializeAccountPage();
