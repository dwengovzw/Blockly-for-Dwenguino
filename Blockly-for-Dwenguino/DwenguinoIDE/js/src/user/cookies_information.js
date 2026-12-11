/**
 *
 */
class CookiesInformation {

    constructor(){
    }

    /**
     * Initialize
     */
    initCookiesInformation(){
        this.loadCookiesInformationDialog();
        //this.addCookiesInformationDialogEventHandlers();
        this.showCookiesInformationDialog();
    }

    /**
     * 
     */
    loadCookiesInformationDialog(){
        const t = (key) => DwenguinoBlocklyLanguageSettings.translateFrom('cookieConsent', [key]);
        const element = (tag, key) => $('<' + tag + '>').text(t(key));
        $("#cookiesModal .modal-header").text(t('whatAreCookiesTitle'));
        let closeButton = $('<button type="button" class="close" data-dismiss="modal" data-bs-dismiss="modal"><span aria-hidden="true">&times;</span></button>')
            .attr('aria-label', t('close'));
        $("#cookiesModal .modal-header").append(closeButton);
        const message = $("#cookiesModal .modal-body .message");
        message.empty();
        message.append(element('p', 'whatAreCookiesDescription1'));
        message.append(element('p', 'whatAreCookiesDescription2'));
        message.append(element('h5', 'whichCookiesTitle').addClass('mt-4'));
        message.append(element('h6', 'whatAreNecessaryCookiesTitle').addClass('mt-3 font-weight-bold'));
        message.append(element('p', 'whatAreNecessaryCookiesDescription'));
        message.append(element('h6', 'dwengoCookieTitle').addClass('font-italic'));
        message.append(element('p', 'dwengoCookieDescription'));
        message.append(element('h6', 'analyticsCookieTitle').addClass('mt-3 font-weight-bold'));
        message.append(element('p', 'analyticsCookieDescription'));
        message.append($('<p id="analytics-choice" class="font-italic">'));
        message.append($('<div class="d-flex">')
            .append($('<button id="analytics-allow" type="button" class="btn btn-sm btn-outline-success mr-2">').text(t('accept')))
            .append($('<button id="analytics-refuse" type="button" class="btn btn-sm btn-outline-secondary">').text(t('refuse'))));
        this.showAnalyticsChoice();
        $("#analytics-allow").click(() => this.chooseAnalytics(true));
        $("#analytics-refuse").click(() => this.chooseAnalytics(false));

        $("#cookiesModal .modal-footer").empty();
        $("#cookiesModal .modal-footer").append($('<button type="button" class="btn btn-default" data-dismiss="modal" data-bs-dismiss="modal">').text(t('close')));
    }

    /** Shows whether Google Analytics is allowed now (see analytics.ejs). */
    showAnalyticsChoice(){
        const granted = window.dwengoAnalytics && window.dwengoAnalytics.choice() === "granted";
        $("#analytics-allow").toggleClass("active", granted);
        $("#analytics-refuse").toggleClass("active", !granted);
        $("#analytics-choice").text(DwenguinoBlocklyLanguageSettings.translateFrom('cookieConsent', [granted ? 'analyticsGranted' : 'analyticsDenied']));
    }

    chooseAnalytics(granted){
        if (window.dwengoAnalytics) {
            window.dwengoAnalytics.set(granted);
        }
        $("#cookie-consent").remove();
        this.showAnalyticsChoice();
    }

    /**
     * Adds event handlers
     */
    addCookiesInformationDialogEventHandlers(){
        $('.close').click(() => {
            //this.hideTutorialDialog();
        });
    }

    /**
     * 
     */
    showCookiesInformationDialog(){
        $("#cookiesModal").modal('show');
    }

    /**
     * 
     */
    hideCookiesInformationDialog(){
        $('#cookiesModal').modal("hide");
    }
}

export default CookiesInformation;