/*
 * The pages load blockly_compressed.js, which does not include Closure's `goog`.
 * The block, generator and message files still start with goog.provide and goog.require,
 * so this file supplies the three parts of `goog` they use. Load it before those files.
 * It can go when Blockly is upgraded (REFACTORING_PLAN.md, A7).
 */
var goog = window.goog || {
    /** Create the namespace object, like Closure does, without replacing existing ones. */
    provide: function (namespace) {
        namespace.split(".").reduce(function (parent, part) {
            parent[part] = parent[part] || {};
            return parent[part];
        }, window);
    },
    /** blockly_compressed.js and the earlier script tags already loaded everything. */
    require: function () {},
    asserts: {
        fail: function (message) {
            throw new Error("Assertion failed: " + message);
        },
    },
};
