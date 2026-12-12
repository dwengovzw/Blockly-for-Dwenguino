/**
 * @jest-environment node
 */

// The parts of the OAuth flow that need no provider: the authorize redirect, the nonce check and
// the redirect after login. The flow with a provider is in routes/oauth_providers.test.ts.

import { describe, expect, it, jest, beforeEach } from '@jest/globals';
import AbstractOAuthController, { safeRedirectPath, redirectUrlAfterLogin } from '../../../../backend/controllers/abstract.oauth.controller';
import { settings } from '../../../../backend/config/settings';

const mockPlatform = 'mockPlatform';

class MockAbstractOAuthController extends AbstractOAuthController {
  constructor() {
    super(mockPlatform);
  }
  providerSettings() {
    return { clientId: 'client-1', clientSecret: 'secret-1', authorizeUrl: 'https://provider.example/authorize', tokenUrl: '',
      userinfoUrl: '', defaultScope: 'openid profile', responseTypes: 'code', logoutUrl: '' };
  }
  toUserInfo() {
    return null;
  }
}

type authStateInterface = {
  platform: string,
  nonce?: string,
  originalTarget?: string,
  originalQuery?: string,
}

beforeEach(() => {
    jest.clearAllMocks();
});

describe('AbstractOAuthController', () => {
  describe('login', () => {
    it('should redirect to the OAuth login URL', () => {
      const authState: authStateInterface = {
        platform: mockPlatform,
      };
      const mockReq = { session: {} };
      const mockRes = {
        status: jest.fn().mockReturnThis(),
        send: jest.fn(),
        redirect: jest.fn(),
        cookie: jest.fn(),
      };
      

      const abstractOAuthController = new MockAbstractOAuthController();
      abstractOAuthController.login(mockReq, mockRes, authState);

      // Assertions
      expect(mockRes.status).not.toHaveBeenCalled();
      expect(mockRes.send).not.toHaveBeenCalled();
      const url = new URL((mockRes.redirect.mock.calls[0] as string[])[0]);
      expect(url.origin + url.pathname).toBe('https://provider.example/authorize');
      expect(url.searchParams.get('client_id')).toBe('client-1');
      expect(url.searchParams.get('scope')).toBe('openid profile');
      expect(url.searchParams.get('response_type')).toBe('code');
      expect(JSON.parse(url.searchParams.get('state') as string)).toEqual({ platform: mockPlatform, nonce: authState.nonce });
      expect(url.search).not.toContain('secret-1');
      expect(authState.nonce).toBeDefined();
      // The nonce goes into a SameSite=Lax cookie: the Strict session cookie is not sent back
      // when the OAuth provider redirects to us.
      expect(mockRes.cookie).toHaveBeenCalledWith('oauth_nonce', authState.nonce,
        expect.objectContaining({ httpOnly: true, sameSite: 'lax' }));
    });

    it('should return an error if the platform name does not match the controller', () => {
      const mockReq = {};
      const mockRes = {
        status: jest.fn().mockReturnThis(),
        send: jest.fn(),
        redirect: jest.fn(),
      };
      const authState = {
        platform: 'invalidPlatform',
      };

      const abstractOAuthController = new MockAbstractOAuthController();
      abstractOAuthController.login(mockReq, mockRes, authState);

      // Assertions
      expect(mockRes.status).toHaveBeenCalledWith(500);
      expect(mockRes.send).toHaveBeenCalledWith({ message: 'Internal server error: platform name does not match controller.' });
      expect(mockRes.redirect).not.toHaveBeenCalled();
    });
  });

  describe('redirect', () => {
    it('should return an error if the platform name does not match the controller', () => {
      const mockReq = {};
      const mockRes = {
        status: jest.fn().mockReturnThis(),
        send: jest.fn(),
      };
      const authState = {
        platform: 'invalidPlatform',
      };

      const abstractOAuthController = new MockAbstractOAuthController();
      abstractOAuthController.redirect(mockReq, mockRes, authState);

      // Assertions
      expect(mockRes.status).toHaveBeenCalledWith(500);
      expect(mockRes.send).toHaveBeenCalledWith({ message: 'Internal server error: platform name does not match controller.' });
    });
  });

  describe('verifyRedirect (nonce check against login CSRF)', () => {
    const makeRes = () => ({
      status: jest.fn().mockReturnThis(),
      send: jest.fn(),
      clearCookie: jest.fn(),
    });

    it('accepts the state when its nonce matches the cookie, and clears the cookie', () => {
      const mockRes = makeRes();
      const ok = new MockAbstractOAuthController().verifyRedirect(
        { cookies: { oauth_nonce: 'abc123' } }, mockRes, { platform: mockPlatform, nonce: 'abc123' });
      expect(ok).toBe(true);
      expect(mockRes.status).not.toHaveBeenCalled();
      expect(mockRes.clearCookie).toHaveBeenCalledWith('oauth_nonce');
    });

    it.each([
      ['a different nonce', { oauth_nonce: 'abc123' }, 'other'],
      ['no nonce in the state', { oauth_nonce: 'abc123' }, undefined],
      ['no nonce cookie', {}, 'abc123'],
      ['no cookies at all', undefined, 'abc123'],
    ])('refuses the login with %s', (_name, cookies, nonce) => {
      const mockRes = makeRes();
      const ok = new MockAbstractOAuthController().verifyRedirect(
        { cookies }, mockRes, { platform: mockPlatform, nonce });
      expect(ok).toBe(false);
      expect(mockRes.status).toHaveBeenCalledWith(401);
    });
  });

  describe('safeRedirectPath (no open redirect after login)', () => {
    it.each(['/', '/simulator', '/dashboard/saved?x=1'])('keeps the local path %s', (target) => {
      expect(safeRedirectPath(target)).toBe(target);
    });

    it.each(['@evil.com', '//evil.com', '/\\evil.com', '.evil.com', 'https://evil.com', '/x\nSet-Cookie: a=b', '', undefined, 42])(
      'replaces %p by /', (target) => {
        expect(safeRedirectPath(target)).toBe('/');
      });

    it('builds the URL on SERVER_URL only', () => {
      const url = redirectUrlAfterLogin({ originalTarget: '@evil.com', originalQuery: '' });
      expect(url).toBe(`${settings.serverUrl}/`);
    });
  });

  describe('logout', () => {
    it('goes back to the IDE when the provider has no logout page', () => {
      const mockRes = { redirect: jest.fn() };
      new MockAbstractOAuthController().logout({}, mockRes);
      expect(mockRes.redirect).toHaveBeenCalledWith(settings.serverUrl);
    });
  });
});
