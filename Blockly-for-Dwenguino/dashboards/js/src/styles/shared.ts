import { css } from 'lit';
export const noselect = css`
.noselect {
    -webkit-touch-callout: none; /* iOS Safari */
      -webkit-user-select: none; /* Safari */
       -khtml-user-select: none; /* Konqueror HTML */
         -moz-user-select: none; /* Old versions of Firefox */
          -ms-user-select: none; /* Internet Explorer/Edge */
              user-select: none; /* Non-prefixed version, currently
                                    supported by Chrome, Edge, Opera and Firefox */
  }`

  export const buttonStyles = css`
    .dwengo-button {
        background-color: var(--theme-accentFillSelected);
        border-radius: 2.5px;
        padding: 2.5px;
        margin: 2.5px;
        display: flex;
        justify-content: center;
        align-items: center;
        border: none;
        cursor: pointer;
        color: var(--theme-white);
    }
    .dwengo-button-icon {
        display: flex;
        justify-content: center;
        align-items: center;
        color: var(--theme-white);
    }
    .dwengo-warning-button {
        background-color: var(--theme-danger-color);
        color: var(--theme-white);
        padding: 2.5px;
    }`

    export const iconStyle = css`
        .dwengo-icon {
            background-color: var(--theme-accentFillSelected);
            border-radius: 2.5px;
            padding: 2.5px;  
            color: white;
            font-weight: 300;
        }
        .dwengo-clickable-icon:hover {
            cursor: pointer;
        }`

    export const borderStyle = css`
        .dwengo-border {
            border: 1px solid var(--theme-accentFillSelected);
            border-radius: 5px;
        }
        .dwengo-border-highlight {
            box-shadow: 0 0 10px 0 var(--theme-accentFillSelected);
            border-width: 2px;
        }`
/** A Vaadin icon button (theme="icon tertiary") in Dwengo's colours, big enough to tap. */
export const iconButtonStyles = css`
    vaadin-button.icon-button {
        min-width: var(--dwengo-touch-target, 44px);
        height: var(--dwengo-touch-target, 44px);
        padding: 0;
        color: var(--dwengo-primary, #4e7d24);
        border-radius: var(--dwengo-radius-m, 8px);
    }
    vaadin-button.icon-button:hover:not([disabled]) {
        background: var(--dwengo-green-light, #eef6e6);
    }
    vaadin-button.icon-button.danger {
        color: var(--dwengo-error, #c62828);
    }
    vaadin-button.icon-button.danger:hover:not([disabled]) {
        background: var(--dwengo-error-bg, #fbe7e7);
    }
`
