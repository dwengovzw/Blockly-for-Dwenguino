/*
 * Blockly from npm for the pages that load the block and generator scripts with <script> tags
 * (index.ejs, readonly.ejs). Writes into DwenguinoIDE/js/dist/blockly/:
 *   blockly.bundle.js   Blockly with the colour and multiline fields, as the global `Blockly`
 *   msg/<lang>.js       Blockly's texts per IDE language, loaded by the page after the bundle
 *   media/              sounds, cursors and icons (the `media` option of Blockly.inject)
 * Used by webpack.config.cjs and webpack.config.dev.cjs.
 */
const path = require("path");
const CopyPlugin = require("copy-webpack-plugin");

/** IDE language code → Blockly language file. The IDE calls Malay "my"; for Blockly that is Burmese. */
const LANGUAGES = { en: "en", nl: "nl", es: "es", fr: "fr", it: "it", de: "de", my: "ms", pl: "pl", el: "el", ar: "ar" };

const BLOCKLY = path.join(__dirname, "node_modules", "blockly");

module.exports = function blocklyConfig(mode) {
    return {
        name: "blockly",
        mode,
        entry: {
            blockly: "./Blockly-for-Dwenguino/DwenguinoIDE/js/src/blockly/blockly_global.js",
        },
        output: {
            path: path.resolve(__dirname, "Blockly-for-Dwenguino/DwenguinoIDE/js/dist/blockly"),
            filename: "[name].bundle.js",
            clean: true,
        },
        resolve: { extensions: [".js", ".ts"] },
        module: {
            rules: [
                {
                    // The pin table of the boards (shared/types/board_pins.ts) is TypeScript.
                    test: /\.ts$/,
                    include: [path.resolve(__dirname, "shared")],
                    use: {
                        loader: "babel-loader",
                        options: {
                            presets: [["@babel/preset-env", { targets: { browsers: ["last 2 version"] } }], "@babel/preset-typescript"],
                        },
                    },
                },
            ],
        },
        plugins: [
            new CopyPlugin({
                patterns: [
                    ...Object.entries(LANGUAGES).map(([lang, file]) => ({
                        from: path.join(BLOCKLY, "msg", `${file}.js`),
                        to: `msg/${lang}.js`,
                    })),
                    { from: path.join(BLOCKLY, "media"), to: "media" },
                ],
            }),
        ],
        devtool: mode === "development" ? "source-map" : false,
        performance: { hints: false },
    };
};
