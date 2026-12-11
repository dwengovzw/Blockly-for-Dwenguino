import { localized, msg } from "@lit/localize";
import { LitElement, css, html } from "lit";
import { customElement } from "lit/decorators.js"; // needs .js to transpile

@localized()
@customElement("dwengo-intro-page")
class IntroPage extends LitElement {


    protected render() {
        return html`${msg("Welcome to Dwengo. Create an account or log in to make your own portfolio.")}`
    }
}


export default IntroPage