/**
 * The cookie information dialog, where a visitor can also change the analytics choice
 * (see analytics.ejs).
 */
class CookiesInformation {

    initCookiesInformation(){
        const t = (key) => DwenguinoBlocklyLanguageSettings.translateFrom('cookieConsent', [key]);
        const element = (tag, key, className = "") => {
            const node = document.createElement(tag);
            node.textContent = t(key);
            if (className) {
                node.className = className;
            }
            return node;
        };
        const body = document.createElement("div");
        body.className = "cookie-information";
        body.append(
            element("p", "whatAreCookiesDescription1"),
            element("p", "whatAreCookiesDescription2"),
            element("h3", "whichCookiesTitle"),
            element("h4", "whatAreNecessaryCookiesTitle"),
            element("p", "whatAreNecessaryCookiesDescription"),
            element("h5", "dwengoCookieTitle"),
            element("p", "dwengoCookieDescription"),
            element("h4", "analyticsCookieTitle"),
            element("p", "analyticsCookieDescription"),
        );
        this.choice = element("p", "analyticsDenied", "cookie-information__choice");
        this.allow = document.createElement("vaadin-button");
        this.allow.id = "analytics-allow";
        this.allow.textContent = t("accept");
        this.allow.addEventListener("click", () => this.chooseAnalytics(true));
        this.refuse = document.createElement("vaadin-button");
        this.refuse.id = "analytics-refuse";
        this.refuse.textContent = t("refuse");
        this.refuse.addEventListener("click", () => this.chooseAnalytics(false));
        const buttons = document.createElement("div");
        buttons.className = "cookie-information__buttons";
        buttons.append(this.allow, this.refuse);
        body.append(this.choice, buttons);
        this.showAnalyticsChoice();

        window.DwengoUI.showDialog({
            id: "cookiesModal",
            title: t("whatAreCookiesTitle"),
            body,
            width: "40rem",
            buttons: [{ label: t("close"), value: "close", theme: "primary" }],
        });
    }

    /** Shows whether Google Analytics is allowed now (see analytics.ejs). */
    showAnalyticsChoice(){
        const granted = window.dwengoAnalytics && window.dwengoAnalytics.choice() === "granted";
        this.allow.setAttribute("theme", granted ? "primary" : "");
        this.refuse.setAttribute("theme", granted ? "" : "primary");
        this.allow.setAttribute("aria-pressed", String(granted));
        this.refuse.setAttribute("aria-pressed", String(!granted));
        this.choice.textContent = DwenguinoBlocklyLanguageSettings.translateFrom('cookieConsent', [granted ? 'analyticsGranted' : 'analyticsDenied']);
    }

    chooseAnalytics(granted){
        if (window.dwengoAnalytics) {
            window.dwengoAnalytics.set(granted);
        }
        $("#cookie-consent").remove();
        this.showAnalyticsChoice();
    }
}

export default CookiesInformation;
