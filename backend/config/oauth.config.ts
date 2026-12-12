import db from "./db.config.js"
import { settings } from "./settings.js"

const { github, leerId, beACM } = settings.oauth
const redirectUrl = encodeURIComponent(settings.oauthRedirectUrl)
const postLogoutRedirect = encodeURIComponent(settings.oauthPostLogoutRedirect)

const oauthConfig = {
    authorizeUrlMap: {},
    accessTokenUrlMap: {},
    queryStringMap: {},
    logoutUrlMap: {}
}

oauthConfig.authorizeUrlMap[db.PLATFORMS.github] = ((state, scope=github.defaultScope) => {return `${github.authorizeUrl}?client_id=${github.clientId}&redirect_uri=${redirectUrl}&state=${state}&scope=${scope}`});
oauthConfig.authorizeUrlMap[db.PLATFORMS.leerId] = ((state, scope=leerId.defaultScope) => {return `${leerId.authorizeUrl}?client_id=${leerId.clientId}&redirect_uri=${redirectUrl}&state=${state}&scope=${encodeURIComponent(scope)}&response_type=${leerId.responseTypes}`});
oauthConfig.authorizeUrlMap[db.PLATFORMS.beACM] = ((state, scope=beACM.defaultScope) => {return `${beACM.authorizeUrl}?client_id=${beACM.clientId}&redirect_uri=${redirectUrl}&state=${state}&scope=${encodeURIComponent(scope)}&response_type=${beACM.responseTypes}`});

oauthConfig.accessTokenUrlMap[db.PLATFORMS.github] = ((code) => {return `${github.tokenUrl}?client_id=${github.clientId}&client_secret=${github.clientSecret}&code=${code}`})
oauthConfig.accessTokenUrlMap[db.PLATFORMS.leerId] = ((code) => {return `${leerId.tokenUrl}`})
oauthConfig.accessTokenUrlMap[db.PLATFORMS.beACM] = ((code) => {return `${beACM.tokenUrl}`})

oauthConfig.queryStringMap[db.PLATFORMS.leerId] = (code => {
    return `client_id=${leerId.clientId}&client_secret=${leerId.clientSecret}&code=${code}&grant_type=${encodeURIComponent("authorization_code")}&redirect_uri=${redirectUrl}`
})
oauthConfig.queryStringMap[db.PLATFORMS.beACM] = (code => {
    return `client_id=${beACM.clientId}&client_secret=${beACM.clientSecret}&code=${code}&grant_type=${encodeURIComponent("authorization_code")}&redirect_uri=${redirectUrl}`
})

oauthConfig.logoutUrlMap[db.PLATFORMS.github] = `${github.logoutUrl}?client_id=${github.clientId}&post_logout_redirect_uri=${postLogoutRedirect}`
oauthConfig.logoutUrlMap[db.PLATFORMS.leerId] = `${leerId.logoutUrl}?client_id=${leerId.clientId}&post_logout_redirect_uri=${postLogoutRedirect}`
oauthConfig.logoutUrlMap[db.PLATFORMS.beACM] =  `${beACM.logoutUrl}?client_id=${beACM.clientId}&post_logout_redirect_uri=${postLogoutRedirect}`

export default oauthConfig;
