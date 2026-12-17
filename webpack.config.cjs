const path = require("path");
const CompressionPlugin = require("compression-webpack-plugin");

const blocklyConfig = require("./webpack.blockly.cjs");

module.exports = [
    blocklyConfig("production"),
    {
        name: "simulator",
        mode: "production",
        entry: {
            app: './Blockly-for-Dwenguino/DwenguinoIDE/js/src/dwenguino_blockly.js',
        },
        resolve:{
            extensions: ['.js', '.cjs', '.ttf', '.json', '.jsx', '', '.ts', '.tsx'],
            fullySpecified: false,
            // JS-Interpreter (js/lib/js-interpreter) asks for Node's vm only when it runs in Node.
            fallback: { vm: false },
        },
        output: {
            path: path.resolve('./Blockly-for-Dwenguino/DwenguinoIDE/js/dist'),
            filename: 'dwenguinoblockly.bundle.js',
            // a part that is loaded later has its name in its file name when it has one (a scenario: scenario-<name>)
            chunkFilename: '[name].dwenguinoblockly.bundle.js',
            // remove chunks and source maps left over from earlier builds; blockly/ is the Blockly build's
            clean: { keep: /^blockly[\\/]/ },
        },
        module: {
            rules: [
                {
                    test: /\.tsx?$/,
                    include: [
                        path.resolve(
                          "Blockly-for-Dwenguino/DwenguinoIDE"
                        ),
                        path.resolve(
                          "shared/"
                        )
                    ],
            
                    exclude: [
                        path.resolve(
                          "backend/"
                        ),
                        path.resolve(
                          "Blockly-for-Dwenguino/DwenguinoIDE/js/dist"
                        ),
                        /node_modules/
                    ],
                    resolve: {
                        fullySpecified: false,
                      },
                    use:{
                        loader: 'babel-loader',
                        options: {
                            presets: [
                                ["@babel/preset-env",
                                {
                                    'targets': {
                                        'browsers': ['last 2 version']
                                    }
                                }], 
                                "@babel/preset-react",
                                "@babel/preset-typescript",
                            ],
                            plugins: ["@babel/plugin-proposal-class-properties",
                                    "@babel/plugin-transform-classes",
                                    '@babel/plugin-transform-runtime',
                                    "autobind-class-methods"]
                        }
                    }
                },
                {
                    test: /\.m?js$/,
                    type: "javascript/auto",
                    resolve: {
                        fullySpecified: false,
                      },
                    exclude: /node_modules/, 
                    use:{
                        loader: 'babel-loader',
                        options: {
                            presets: [
                                ["@babel/preset-env",
                                {
                                    'targets': {
                                        'browsers': ['last 4 version']
                                    }
                                }],
                                "@babel/preset-react",
                                "@babel/preset-typescript",
                            ],
                            plugins: ["@babel/plugin-proposal-class-properties",
                                    "@babel/plugin-transform-classes",
                                    '@babel/plugin-transform-runtime',
                                    "autobind-class-methods"]
                        }
                    }
                },
                {
                    test: /\.css$/,
                    use: ['style-loader', 'css-loader']
                },
                {
                    test: /\.ttf$/,
                    type: "asset/resource"
                },
                {
                    test: /\.stl$/i,
                    type: "asset/resource"
                }
            ]
        },
        plugins: [new CompressionPlugin()],
        optimization: {
            minimize: true,
            chunkIds: "size",
            splitChunks: {
                chunks: 'async',
                minSize: 20000,
                minRemainingSize: 0,
                minChunks: 1,
                maxAsyncRequests: 30,
                maxInitialRequests: 30,
                enforceSizeThreshold: 50000,
                cacheGroups: {
                  defaultVendors: {
                    test: /[\\/]node_modules[\\/]/,
                    priority: -10,
                    reuseExistingChunk: true,
                  },
                  default: {
                    minChunks: 2,
                    priority: -20,
                    reuseExistingChunk: true,
                  },
                },
              },
        },
        devtool: false,
    },
    {
        name: "dashboards",
        mode: "production",
        context: path.resolve(__dirname, "Blockly-for-Dwenguino"),
        entry: {
            app: path.resolve(__dirname, "Blockly-for-Dwenguino/dashboards/js/src/dashboard.ts"),
            // The IDE's language and texts alone, for readonly.ejs
            ide_i18n: path.resolve(__dirname, "Blockly-for-Dwenguino/dashboards/js/src/localization/ide_i18n_entry.ts"),
        },
        output: {
            path: path.resolve(__dirname, 'Blockly-for-Dwenguino/dashboards/js/dist/'),
            filename: (pathData) => pathData.chunk.name === "app" ? "dashboards.bundle.js" : "[name].bundle.js",
            // Named chunks keep their name: the IDE pages load locale-<lang>.chunk.js with a <script> tag
            chunkFilename: "[name].chunk.js",
            clean: true, // remove chunks and source maps left over from earlier builds
        },
        resolve:{
            extensions: ['.ts', '.js', '.cjs', '.ttf', '.json', '.jsx', '.tsx']  
        },
        module: {
            rules: [
                
                {
                    test: /\.css$/i,
                    use: ['style-loader', 
                        { loader: "css-modules-typescript-loader"},
                        {
                                loader: "css-loader",
                                options: {
                                    modules: true,
                                    sourceMap: false
                                }
                        }, 'postcss-loader']
                },
                {
                    test: /\.tsx?$/,
                    include: [
                        path.resolve(
                        __dirname,
                          "Blockly-for-Dwenguino/dashboards/js/src"
                        ),
                        path.resolve(
                          "Blockly-for-Dwenguino/dashboards/generated"
                        ),
                        // The model of the breadboard, which its editor (components/ide/breadboard_editor.ts) draws
                        path.resolve(
                          "Blockly-for-Dwenguino/DwenguinoIDE/js/src/scenario/breadboard"
                        ),
                        // The project as one file, which the download of handed-in work writes (components/assignments/download_all.ts)
                        path.resolve(
                          "Blockly-for-Dwenguino/DwenguinoIDE/js/src/project"
                        ),
                        path.resolve(
                          "shared/"
                        )
                    ],
            
                    exclude: [
                        path.resolve(
                        __dirname,
                        "backend/"
                        ),
                        /node_modules/
                    ],
                    use:["babel-loader", 
                    {
                        loader: 'ts-loader',
                        options:{
                            configFile: "dashboards.tsconfig.json"
                        },
                    }]
                },
                {
                    test: /\.(eot|svg|ttf|woff|woff2|png|jpg|gif)$/i,
                    type: 'asset',
                  },
            ]
        },
        plugins: [
            new CompressionPlugin(),
        ],
        optimization: {
            minimize: true,
            chunkIds: "size",
            splitChunks: {
                chunks: 'async',
                minSize: 20000,
                minRemainingSize: 0,
                minChunks: 1,
                maxAsyncRequests: 30,
                maxInitialRequests: 30,
                enforceSizeThreshold: 50000,
                cacheGroups: {
                  defaultVendors: {
                    test: /[\\/]node_modules[\\/]/,
                    priority: -10,
                    reuseExistingChunk: true,
                  },
                  default: {
                    minChunks: 2,
                    priority: -20,
                    reuseExistingChunk: true,
                  },
                },
              },
        }
    }
];

module.exports.parallelism = 1;
