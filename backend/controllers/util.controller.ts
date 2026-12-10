// This module contains the utils controller responsible for functions like:
// compiling, uploading and error handling

// Module for handling external execution
import childProcess from 'child_process';
const exec = childProcess.exec;
import fs from 'fs';
import path from 'path';
import { mkdirp } from 'mkdirp'
import { logger } from '../utils/logger.js';
import { buildCompilerEnv, compilerUserOptions, validateSketchSource, hideServerPaths } from './compile_guard.js';

/**
 * A board compiled with arduino-cli. Everything here is fixed server-side: no part of a
 * request ends up in these values, because they are put into shell commands.
 */
interface ArduinoCliBoard {
    /** Fully qualified board name; the platform is vendored in compilation/hardware/. */
    fqbn: string;
    /** Extra library folders (relative to the compilation folder), passed with --libraries. */
    libraries: string[];
    /**
     * The file sent to the user, given the build folder and the sketch name. When
     * convertCommand is set it is the output of that command, otherwise a compile output.
     */
    downloadFile: (buildDir: string, sketchName: string) => string;
    /** Optional command that turns the compile output into the download file. */
    convertCommand?: (buildDir: string, sketchName: string, uf2conv: string) => string;
}

class UtilController{
    //prefix = "."; // This is only required for debugging default should be .
    static prefix:string = "backend"; // This is only required for debugging default should be .
    static compilationFolder:string = "compilation";
    static sketchPrefix:string = "sketch-";
    static deployedOS:string = process.env.DEPLOYED_OS || "linux";
    static externalCommandTimeoutMs:number = parseInt(process.env.EXTERNAL_COMMAND_TIMEOUT_MS || "180000", 10);
    static externalCommandMaxBuffer:number = parseInt(process.env.EXTERNAL_COMMAND_MAX_BUFFER || String(20 * 1024 * 1024), 10);

    static arduinoCliBoards: Record<"halberd" | "dwenguino_v3", ArduinoCliBoard> = {
        // nRF52: compile to hex, then convert to UF2 for the UF2 bootloader.
        halberd: {
            fqbn: "dwengo:nrf52:halberd",
            libraries: [],
            downloadFile: (buildDir, sketchName) => buildDir + "/" + sketchName + ".uf2",
            convertCommand: (buildDir, sketchName, uf2conv) => "python3 " + uf2conv + " " + buildDir + "/" + sketchName + ".ino.hex"
                + " -f 0xada52840 --convert --output " + buildDir + "/" + sketchName + ".uf2",
        },
        // ESP32-S3: the platform's build recipe already writes <sketch>.ino.uf2 for TinyUF2.
        dwenguino_v3: {
            fqbn: "dwengo:esp32:dwenguino_v3",
            libraries: ["board_libraries/dwenguino_v3"],
            downloadFile: (buildDir, sketchName) => buildDir + "/" + sketchName + ".ino.uf2",
        },
    };

  
    static handleExternalCommand(command, errorHandler, successHandler){
        UtilController.handleExternalCommandWithEnv(command, {}, errorHandler, successHandler);
    }

    /**
     * Runs a toolchain command. The command gets a minimal environment (see buildCompilerEnv)
     * plus extraEnv, never the server's secrets, and runs as COMPILE_UID/COMPILE_GID when set.
     */
    static handleExternalCommandWithEnv(command, extraEnv: Record<string, string>, errorHandler, successHandler){
        logger.debug("compile step:", command);
        exec(command, {
                timeout: UtilController.externalCommandTimeoutMs,
                maxBuffer: UtilController.externalCommandMaxBuffer,
                env: buildCompilerEnv(extraEnv),
                ...compilerUserOptions()
            },
            (error, stdout, stderr) => {
                if (error !== null) {
                    errorHandler(error, stderr);
                }else{
                    successHandler(stdout);
                }
            }
        );
    }

    /**
     * Checks the code in the request and, when it may be compiled, saves it and runs next.
     * Otherwise the user gets an error message explaining why the code was refused.
     */
    static startCompile(req, res, filename: (objid: string) => string, next: (res, objid: string) => void) {
        let code = req.data?.["code"];
        let refusal = validateSketchSource(code);
        if (refusal) {
            return UtilController.sendErrorMessage(res, "error", "The program was not compiled", null, refusal);
        }
        let objid = UtilController.makeid(20);
        UtilController.saveFileAndRunNext(code, res, objid, filename(objid), next);
    }

    // Handle the compilation and translation to file compatible with the usb bootloader.
    static getDwenguinoBinary(req, res) {
        UtilController.startCompile(req, res, () => "sketch.cpp", UtilController.generateBinaryDwenguino);
    }

    // Handle the compilation for Halberd board and translation to file compatible with the UF2 bootloader.
    static getHalberdBinary(req, res) {
        UtilController.startCompile(req, res, (objid) => "sketch-" + objid + ".ino",
            (res, objid) => UtilController.generateBinaryArduinoCli(res, objid, "halberd"));
    }

    // Handle the compilation for the Dwenguino V3 (ESP32-S3), producing a file for its TinyUF2 bootloader.
    static getDwenguinoV3Binary(req, res) {
        UtilController.startCompile(req, res, (objid) => "sketch-" + objid + ".ino",
            (res, objid) => UtilController.generateBinaryArduinoCli(res, objid, "dwenguino_v3"));
    }

    /**
     * Make random id: https://stackoverflow.com/a/1349426/13057688
     */
    static makeid(length) {
        var result           = '';
        var characters       = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
        var charactersLength = characters.length;
        for ( var i = 0; i < length; i++ ) {
            result += characters.charAt(Math.floor(Math.random() * charactersLength));
        }
        return result;
    }

      /**
     * Saves code in the request body to a file.
     * @param {string} code 
     * @param {Callback} errorHandler 
     * @param {Callback} successHandler 
     */
    static saveFile(code, objid, filename, errorHandler, successHandler){
        let filename_absolute =  path.resolve(UtilController.prefix + '/' + UtilController.compilationFolder + '/sketch-' + objid + '/' + filename);

        mkdirp(path.dirname(filename_absolute)).then(() => {
            fs.writeFile(filename_absolute, code, (error) => {
                if (error){ 
                    errorHandler(error);
                    return;
                }
                // The compiler may run as another user (COMPILE_UID), which must own the folder.
                let { uid, gid } = compilerUserOptions();
                if (uid !== undefined && gid !== undefined) {
                    try {
                        fs.chownSync(path.dirname(filename_absolute), uid, gid);
                        fs.chownSync(filename_absolute, uid, gid);
                    } catch (err) {
                        errorHandler(err);
                        return;
                    }
                }
                successHandler();
            })
        }).catch((err)=>{
            if (err){
                errorHandler(err) // Error if unable to create directory structure
                return
            }
        });  
    }



    /**
     * Saves the code in the request to a file and executes the next action with res as parameter
     * @param {*} req 
     * @param {*} res 
     * @param {Callback} next 
     */
    static saveFileAndRunNext(code, res, objid, filename, next){
        UtilController.saveFile(code, objid, filename, (error)=>{
            logger.error("Unable to write the program file", error);
            UtilController.sendErrorMessage(res, "error", "Unable to wirte file", error, "");
        }, ()=>{
            next(res, objid);
        }); 
    }


    /**
     * Compiles the saved sketch with arduino-cli for one of the arduinoCliBoards, converts the
     * result if the board needs it and sends the file for download.
     * The board's platform is vendored in compilation/hardware/; ARDUINO_DIRECTORIES_USER points
     * at the sketch folder, which links to it. Its toolchain is installed by
     * deploy/install_compilation_toolchains.sh.
     */
    static generateBinaryArduinoCli(res, objid, boardKey: keyof typeof UtilController.arduinoCliBoards){
        let board = UtilController.arduinoCliBoards[boardKey];
        let command_location = path.resolve(UtilController.prefix + "/" + UtilController.compilationFolder);
        let command_path = command_location + "/bin/" + UtilController.deployedOS;
        let compile_command = command_path + "/arduino-cli";
        let uf2_command = command_path + "/uf2conv.py";
        let sketch_name = UtilController.sketchPrefix + objid;
        let sketch_dir = command_location + "/" + sketch_name;
        let build_dir = sketch_dir + "/build-" + objid;
        let download_file = board.downloadFile(build_dir, sketch_name);
        let library_flags = board.libraries.map((library) => " --libraries " + command_location + "/" + library).join("");

        let sendDownload = () => {
            res.download(download_file, "program" + path.extname(download_file), (err) => {
                // Remove the sketch folder with the build output
                UtilController.cleanupCompile(objid)
            });
        };

        // Link the hardware folder into the temporary sketch folder
        UtilController.handleExternalCommand("ln -s " + command_location + "/hardware " + sketch_dir + "/", (
            error, stderr)=>{
                UtilController.cleanupCompile(objid)
                UtilController.sendErrorMessage(res, "error", "An error occured during hardware folder symlink", error, stderr);
            },
            (stdout)=>{
                // Compile with ARDUINO_DIRECTORIES_USER pointing to the sketch folder, which links to our hardware folder.
                // Only this variable is added to the compiler's minimal environment (see buildCompilerEnv).
                let env = { ARDUINO_DIRECTORIES_USER: sketch_dir };
                let compile_cmd = compile_command + " compile --fqbn " + board.fqbn + library_flags + " " + sketch_dir + " --build-path " + build_dir;
                UtilController.handleExternalCommandWithEnv(compile_cmd, env,
                    (error, stderr) => {
                        // If compile fails, send error message to client.
                        UtilController.cleanupCompile(objid)
                        UtilController.sendErrorMessage(res, "error", "An error occured during compilation", error, stderr);
                    }, stdout => {
                        if (!board.convertCommand) {
                            sendDownload();
                            return;
                        }
                        // Convert the compile output into the file for the bootloader (e.g. hex to uf2)
                        UtilController.handleExternalCommand(board.convertCommand(build_dir, sketch_name, uf2_command),
                            (error, stderr) => {
                                // If uf2 conversion fails, send error message to client.
                                UtilController.cleanupCompile(objid)
                                UtilController.sendErrorMessage(res, "error", "An error occured during UF2 conversion", error, stderr);
                            }, (stdout) => {
                                sendDownload();
                            }
                        );
                    }
                );
            }
        )

    }
    /**
     * Cleans previous compiles, compiles the current code file saved on the server, adds signature and returns file for download
     * @param {*} res 
     */
    static generateBinaryDwenguino(res, objid){
        let objdir = "build-" + objid
        let command_path = path.resolve(UtilController.prefix + "/" + UtilController.compilationFolder + "/bin/" + UtilController.deployedOS + "/");
        let compile_command = command_path + "/make";
        let command_location = path.resolve(UtilController.prefix + "/compilation");
        let sign_command = path.resolve(UtilController.prefix + "/compilation/signature/package.sh");
        let file_to_sign = path.resolve(UtilController.prefix + "/compilation/sketch-" + objid + "/" + objdir + "/sketch-" + objid + ".elf");
        // Each compile writes its own signature: a shared file gets mixed up by compiles at the same time.
        let signature_file = path.resolve(UtilController.prefix + "/compilation/sketch-" + objid + "/" + objdir + "/sig.bin");
        let binary_file = path.resolve(UtilController.prefix + "/compilation/sketch-" + objid + "/" + objdir + "/sketch-" + objid + ".bin");
        let tmp_file = path.resolve(UtilController.prefix + "/compilation/sketch-" + objid + "/" + objdir + "/output-" + objid + ".bin");
        // Copy hardware folder to sketch folder (create first) to enable compilation using makefile
        UtilController.handleExternalCommand("ln -s " + command_location + "/hardware " + command_location +  "/sketch-" + objid + "/ && cp " + command_location + "/Makefile " + command_location +  "/sketch-" + objid + "/", (error, stderr)=>{
            UtilController.cleanupCompile(objid)
            UtilController.sendErrorMessage(res, "error", "An error occured during hardware folder symlink", error, stderr);
        }, (stdout)=>{
            // First try to clean the previous code
            UtilController.handleExternalCommand(compile_command + ' -C ' + command_location +  "/sketch-" + objid + " OBJDIR=" + objdir + ' clean', 
            (error, stderr) => {
                // If clean fails, send error message to client.
                UtilController.cleanupCompile(objid)
                UtilController.sendErrorMessage(res, "error", "An error occured during clean operation", error, stderr);
            }, (stdout) => {
                // Clean successful -> compile
                UtilController.handleExternalCommand(compile_command + ' -C ' + command_location +  "/sketch-" + objid + " OBJDIR=" + objdir, 
                (error, stderr) => {
                    // If compile fails, send error message to client;
                    UtilController.cleanupCompile(objid)
                    UtilController.sendErrorMessage(res, "error", "An error occured during compilation", error, stderr);
                }, (stdout => {
                    // Compile successful -> add signature
                    UtilController.handleExternalCommand(sign_command + " " + signature_file + " " + file_to_sign + " " + binary_file + " " + tmp_file, 
                    (error, stderr) => {
                        // If sign fails, send error message to client.
                        UtilController.cleanupCompile(objid)
                        UtilController.sendErrorMessage(res, "error", "An error occured during signing", error, stderr);
                    }, (stdout) => {
                        res.download(binary_file, "program.dw", (err) => {
                            // Remove the object folder and sketch.cpp file
                            UtilController.cleanupCompile(objid)
                        });
                    })
                }))
                
            })
        })
        
    }

    static cleanupCompile(objid){
        let sketchDir = path.resolve(UtilController.prefix + "/" + UtilController.compilationFolder + "/sketch-" + objid);
        try {
            fs.rmSync(sketchDir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
            logger.debug("Removed build folder", sketchDir);
        } catch (error) {
            logger.warn("Unable to remove the build folder", sketchDir, error);
        }
    }

    static sendErrorMessage(res, status, info, error, stderr){
        let compilationFolder = path.resolve(UtilController.prefix + "/" + UtilController.compilationFolder);
        let response = JSON.stringify({
            status: status,
            info: info,
            // Only what the IDE uses; the full error also holds the command with server paths.
            message: error ? { signal: error.signal, code: error.code, killed: error.killed } : {},
            trace: hideServerPaths(String(stderr ?? ""), compilationFolder),
        });
        res.writeHead(200, {
            'Content-Type': "text/plain; charset=utf-8",
            'Content-disposition': 'attachment;filename=' + "error.log",
            'Content-Length': Buffer.byteLength(response, 'utf8')
        });
        res.end(response, 'utf8');
    }

    /**
     * Sets the preferred language of the user as a language cookie, used for email communication.
     * The language should be included as a two-letter country code. This request should be made every
     * time the user changes the language in the frontend application.
     * @param {*} req 
     * @param {*} res 
     */
    static setLanguage(req, res) {
        const { 
            lang
        } = req.body;

        let errors:object[] = [];

        if (!lang) {
            errors.push({msg: "no-lang-included"});
        }

        if (errors.length > 0) {
            res.status(401).send(errors);
        } else {
            res.cookie('lang', lang, { maxAge: 900000, httpOnly: true });
            res.status(200).send(lang);    
        }
        res.status(200);
    };



}

export default UtilController;

