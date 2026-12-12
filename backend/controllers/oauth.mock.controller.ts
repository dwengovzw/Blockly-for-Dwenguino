import { User, IUser } from "../models/user.model.js";
import AbstractOAuthController from "./abstract.oauth.controller.js";
import db from "../config/db.config.js"
import jwt from "jsonwebtoken"
import oauthConfig from "../config/oauth.config.js";
import jwt_settings from "../config/jwt.config.js";
import { redirectUrlAfterLogin } from "./abstract.oauth.controller.js";
import { settings } from "../config/settings.js"

class MockAuthController extends AbstractOAuthController{
    constructor(){
        super(db.PLATFORMS.github, oauthConfig);
    }

    /**
     * This method overrides the default oauth login flow and just logs in the user = starts session.
     * This is for testing only!
     * @param req 
     * @param res 
     * @param authState 
     */
    login(req, res, authState){
        // Second lock: the route only exists with TEST_LOGINS=true, which settings.ts refuses in production.
        if (!settings.testLogins){
            return res.status(404).send({message: "Not found"})
        }
        let userId = req.query?.userId
        if (typeof userId !== "string" || !userId){
            return res.status(401).send({message: "Authentication failed"})
        }
        User.findOne({
            userId: userId,
            platform: (db.PLATFORMS as Record<string, string>).test
        }).exec().then(async (u) => {
            let user:IUser = u as IUser
            // If user does not exist, create it
            if (!user){
                return res.status(401).send({message: "User does not exist"})
            }
            
            let token = jwt.sign({id: user?.userId, platform: user?.platform }, jwt_settings.secret as string, {
                expiresIn: jwt_settings.expiresIn, // 24h
            })        
            //Save new cookie in session and redirect
            req.session.token = token;
            if (user.acceptedTerms) {
                res.redirect(redirectUrlAfterLogin(authState))
            } else {
                res.redirect(`${settings.serverUrl}/dashboard`)
            }
        }, (err) => {
            res.status(500).send({message: err})
        }).catch((err) => {
            if (err) {
                res.status(500).send({message: err})
            }
        });
    }


    /**
     * Github OAuth API redirects to this route when login is successful. 
     * Here we request the oauth token and user info.
     * @param {*} req 
     * @param {*} res 
     */
    redirect(req, res, authState) {
        // The mock login does not use the OAuth redirect: only run the general checks.
        this.verifyRedirect(req, res, authState)
    }

    logout(req, res){
        res.redirect(`${settings.serverUrl}`)
    }
}


export default MockAuthController;
