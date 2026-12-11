const path = require("path");
const MonacoWebpackPlugin = require('monaco-editor-webpack-plugin');
const webpack = require("webpack");



const blocklyConfig = require("./webpack.blockly.cjs");

module.exports = [
    blocklyConfig("development"),
    {
        name: "simulator",
        mode: "development",
        entry: {
            app: './Blockly-for-Dwenguino/DwenguinoIDE/js/src/dwenguino_blockly.js'
        },
        resolve:{
            extensions: ['.js', '.cjs', '.ttf', '.json', '.jsx', '', '.ts', '.tsx'] ,
            fullySpecified: false,
        },
        output: {
            path: path.resolve('./Blockly-for-Dwenguino/DwenguinoIDE/js/dist'),
            filename: 'dwenguinoblockly.bundle.js',
            // remove chunks and source maps left over from earlier builds; blockly/ is the Blockly build's
            clean: { keep: /^blockly[\\/]/ },
        },
        devtool: 'source-map',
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
        plugins: [new MonacoWebpackPlugin()]
    },
    {
        name: "dashboards",
        mode: "development",
        devtool: "eval-source-map",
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
                                    sourceMap: true
                                }
                        }, 'postcss-loader']
                },
                {
                    test: /\.tsx?$/,
                    // 🔒 STRICT boundaries
                    include: [
                        path.resolve(
                        __dirname,
                          "Blockly-for-Dwenguino/dashboards/js/src"
                        ),
                        path.resolve(
                          "Blockly-for-Dwenguino/dashboards/generated"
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
                            configFile: "dev.dashboards.tsconfig.json"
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
            new webpack.DefinePlugin({
              "__DEV__": JSON.stringify(process.env.NODE_ENV || "development"),
            }) 
        ]
    },
    
];

module.exports.parallelism = 1;