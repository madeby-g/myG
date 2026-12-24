import type { PasskeyType } from '../types/lulab';

export function isWebAuthnSupported(): boolean {
  return (
    typeof window !== 'undefined' &&
    typeof navigator !== 'undefined' &&
    typeof window.PublicKeyCredential !== 'undefined' &&
    typeof navigator.credentials?.create === 'function' &&
    typeof navigator.credentials?.get === 'function'
  );
}

export function isInsideIframe(): boolean {
  try {
    return typeof window !== 'undefined' && window.self !== window.top;
  } catch {
    return true;
  }
}

export function suggestPasskeyLabel(keyType: PasskeyType = 'platform'): string {
  if (keyType === 'security-key') return 'Hardware Security Key';
  if (typeof navigator === 'undefined') return 'Device Passkey';
  const ua = navigator.userAgent;
  if (ua.includes('iPhone')) return 'iPhone Passkey';
  if (ua.includes('iPad')) return 'iPad Passkey';
  if (ua.includes('Mac OS X')) return 'Mac Touch ID';
  if (ua.includes('Windows')) return 'Windows Hello';
  if (ua.includes('Android')) return 'Android Passkey';
  return 'Device Passkey';
}

function toBase64Url(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function fromBase64Url(base64Url: string): ArrayBuffer {
  const base64 = base64Url.replace(/-/g, '+').replace(/_/g, '/');
  const padLen = (4 - (base64.length % 4)) % 4;
  const binary = atob(base64 + '='.repeat(padLen));
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes.buffer;
}

function randomChallenge(size = 32): ArrayBuffer {
  const bytes = new Uint8Array(size);
  crypto.getRandomValues(bytes);
  return bytes.buffer;
}

function getRpEntity(): PublicKeyCredentialRpEntity {
  if (typeof window === 'undefined') {
    return { name: 'myG' };
  }
  const host = window.location.hostname;
  const isIp = /^\d+\.\d+\.\d+\.\d+$/.test(host) || host.includes(':');
  if (host && !isIp) {
    return { name: 'myG', id: host };
  }
  return { name: 'myG' };
}

export function formatWebAuthnError(error: unknown): string {
  const name = error instanceof DOMException ? error.name : error instanceof Error ? error.name : '';
  const msg = error instanceof Error ? error.message : String(error);
  const lower = msg.toLowerCase();

  if (
    lower.includes('permissions policy') ||
    lower.includes('publickey-credentials') ||
    (name === 'SecurityError' && isInsideIframe())
  ) {
    return 'Passkeys are blocked inside an embedded preview frame. Open myG directly in its own browser tab to use Touch ID, Face ID, Windows Hello, or a security key.';
  }
  if (name === 'SecurityError') {
    return 'Passkeys require HTTPS (or localhost) with a valid origin.';
  }
  if (name === 'InvalidStateError') {
    return 'A passkey for this authenticator is already registered.';
  }
  if (name === 'NotSupportedError') {
    return 'This browser or device does not support WebAuthn passkeys.';
  }
  if (name === 'NotAllowedError') {
    if (isInsideIframe()) {
      return 'Passkey verification was cancelled or blocked by the embedded frame. Try opening myG directly in a standalone browser tab.';
    }
    return 'Passkey verification was cancelled or timed out.';
  }
  return msg || 'Passkey operation could not be completed.';
}

export async function registerWebAuthnPasskey(input: {
  uid: string;
  email: string;
  displayName: string;
  keyType: PasskeyType;
}): Promise<{ credentialId: string }> {
  if (!isWebAuthnSupported()) {
    throw new Error('This browser does not support WebAuthn passkeys.');
  }

  const userIdBytes = new TextEncoder().encode(input.uid.slice(0, 64));
  const authenticatorSelection: AuthenticatorSelectionCriteria =
    input.keyType === 'platform'
      ? {
          authenticatorAttachment: 'platform',
          residentKey: 'preferred',
          userVerification: 'preferred',
        }
      : input.keyType === 'security-key'
        ? {
            authenticatorAttachment: 'cross-platform',
            residentKey: 'discouraged',
            userVerification: 'preferred',
          }
        : {
            residentKey: 'required',
            userVerification: 'preferred',
          };

  const publicKey: PublicKeyCredentialCreationOptions = {
    challenge: randomChallenge(),
    rp: getRpEntity(),
    user: {
      id: userIdBytes.buffer,
      name: input.email || input.uid,
      displayName: input.displayName || 'myG Member',
    },
    pubKeyCredParams: [
      { type: 'public-key', alg: -7 },
      { type: 'public-key', alg: -257 },
    ],
    authenticatorSelection,
    timeout: 60000,
    attestation: 'none',
  };

  try {
    const credential = (await navigator.credentials.create({
      publicKey,
    })) as PublicKeyCredential | null;
    if (!credential) {
      throw new Error('No passkey credential was returned by the browser.');
    }
    const credentialId = credential.rawId
      ? toBase64Url(credential.rawId)
      : credential.id;
    if (!credentialId) {
      throw new Error('Browser returned an empty passkey identifier.');
    }
    return { credentialId: credentialId.slice(0, 512) };
  } catch (error) {
    throw new Error(formatWebAuthnError(error));
  }
}

export async function verifyWebAuthnPasskey(credentialId?: string): Promise<{ credentialId: string }> {
  if (!isWebAuthnSupported()) {
    throw new Error('This browser does not support WebAuthn passkeys.');
  }

  const rp = getRpEntity();
  const publicKey: PublicKeyCredentialRequestOptions = {
    challenge: randomChallenge(),
    timeout: 60000,
    userVerification: 'preferred',
    ...(rp.id ? { rpId: rp.id } : {}),
    ...(credentialId
      ? {
          allowCredentials: [
            {
              type: 'public-key',
              id: fromBase64Url(credentialId),
            },
          ],
        }
      : {}),
  };

  try {
    const assertion = (await navigator.credentials.get({
      publicKey,
    })) as PublicKeyCredential | null;
    if (!assertion) {
      throw new Error('Passkey verification did not return an assertion.');
    }
    const verifiedId = assertion.rawId
      ? toBase64Url(assertion.rawId)
      : assertion.id;
    return { credentialId: verifiedId };
  } catch (error) {
    throw new Error(formatWebAuthnError(error));
  }
}
