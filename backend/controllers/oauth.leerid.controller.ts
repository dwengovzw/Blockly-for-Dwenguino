import axios from "axios";
import AbstractOAuthController from "./abstract.oauth.controller.js";
import db from "../config/db.config.js"
import oauthConfig from "../config/oauth.config.js";
import MinimalUserInfo from "../datatypes/minimalUserInfo.js";
import { settings } from "../config/settings.js"


class LeerIdOAuthController extends AbstractOAuthController{
    constructor(){
        super(db.PLATFORMS.leerId, oauthConfig);
    }

    /**
     * LeerId OAuth API redirects to this route when login is successful. 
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
                'Content-Type': 'application/x-www-form-urlencoded'
            },
            data: oauthConfig.queryStringMap[authState.platform](req.query.code)
        }).then(async (response) => {
            // Get user info   
            let access_token = response.data.access_token
            console.log(`${new Date().toLocaleString()}: Sending new request.`)
            axios({
                method: "GET",
                url: settings.oauth.leerId.userinfoUrl,
                headers: {
                    'Authorization': `Bearer ${access_token}`
                }
            }).then(async (id_response) => {
                if (!Array.isArray(id_response.data?.ov_leerid_uuid) || id_response.data.ov_leerid_uuid.length < 1){
                    return res.status(401).send({message: "Authentication failed, no valid leerid"})
                }
                try {
                    let minimalUserInfo = new MinimalUserInfo(
                        id_response.data.ov_leerid_uuid[0],
                        db.PLATFORMS.leerId,
                        id_response.data.given_name,
                        id_response.data.family_name,
                        "",
                        [db.ROLES.student, db.ROLES.user]
                    )
                    this.signin(req, res, minimalUserInfo, authState)
                } catch (err) {
                    console.log("Login failed:", err?.message);
                    res.status(401).send({ message: "Authentication failed!" });
                }
                
            }).catch(err => {
                // Log only the status: the response can hold personal data of the user.
                console.log(`${new Date().toLocaleString()}: userinfo request failed with status ${err?.response?.status}`)
                res.status(401).send({ message: "Authentication failed!" })
            })

        }).catch((err) => {
            res.status(401).send({ message: "Authentication failed!" });
        });
    }

    logout(req, res){
        res.redirect(oauthConfig.logoutUrlMap[this.platform]) 
    }
}

export default LeerIdOAuthController;





