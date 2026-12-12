import axios from "axios";
import { Octokit } from 'octokit'
import AbstractOAuthController from "./abstract.oauth.controller.js";
import MinimalUserInfo from "../datatypes/minimalUserInfo.js";
import db from "../config/db.config.js"
import oauthConfig from "../config/oauth.config.js";
import { settings } from "../config/settings.js"



class GithubOAuthController extends AbstractOAuthController{
    constructor(){
        super(db.PLATFORMS.github, oauthConfig);
    }


    /**
     * Github OAuth API redirects to this route when login is successful. 
     * Here we request the oauth token and user info.
     * @param {*} req 
     * @param {*} res 
     */
    redirect(req, res, authState) {
        if (!this.verifyRedirect(req, res, authState)) return // platform and nonce checks
        // Get access token
        axios({
            method: "POST",
            url: oauthConfig.accessTokenUrlMap[authState.platform](req.query.code),
            headers: {
                Accept: "application/json"
            }
        }).then(async (response) => {
            // Get user info
            const octo = new Octokit({
                auth: response.data.access_token
            })
            try {
                let userInfo = await octo.request("GET /user", {});
                let minUserInfo = new MinimalUserInfo(userInfo.data.id.toString(),
                    db.PLATFORMS.github, 
                    userInfo.data.name, 
                    "",
                    userInfo.data.email, 
                    [db.ROLES.student, db.ROLES.user])
                this.signin(req, res, minUserInfo, authState); // Call super class method to sign in
            } catch (err) {
                console.log("GitHub login failed:", err?.message);
                res.status(401).send({ message: "Authentication failed!" });
            }
        }).catch((err) => {
            res.status(401).send({ message: "Authentication failed!" });
        });
    }

    logout(req, res){
        // Github does not support logout, so we just redirect to the homepage
        res.redirect(`${settings.serverUrl}`)
    }
}


export default GithubOAuthController;





