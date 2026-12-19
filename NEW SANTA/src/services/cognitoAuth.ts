/**
 * Amazon Cognito authentication service using AWS SDK for JavaScript v3.
 * Uses only public User Pool Client identifiers (no AWS secret keys ever touch the browser).
 */

import {
  CognitoIdentityProviderClient,
  ConfirmForgotPasswordCommand,
  ConfirmSignUpCommand,
  ForgotPasswordCommand,
  GlobalSignOutCommand,
  InitiateAuthCommand,
  ResendConfirmationCodeCommand,
  SignUpCommand,
  UpdateUserAttributesCommand,
} from '@aws-sdk/client-cognito-identity-provider';

const region = import.meta.env.VITE_COGNITO_REGION || '';
const clientId = import.meta.env.VITE_COGNITO_CLIENT_ID || '';

let client: CognitoIdentityProviderClient | null = null;

function getClient(): CognitoIdentityProviderClient {
  if (!region || !clientId) {
    throw new Error(
      'Amazon Cognito is not configured. Set VITE_COGNITO_REGION and VITE_COGNITO_CLIENT_ID in your environment.',
    );
  }
  if (!client) {
    client = new CognitoIdentityProviderClient({ region });
  }
  return client;
}

export interface CognitoTokens {
  idToken: string;
  accessToken: string;
  refreshToken?: string;
}

export function isCognitoConfigured(): boolean {
  return Boolean(region && clientId);
}

export async function cognitoSignUp(name: string, email: string, password: string) {
  const cmd = new SignUpCommand({
    ClientId: clientId,
    Username: email.trim().toLowerCase(),
    Password: password,
    UserAttributes: [
      { Name: 'email', Value: email.trim().toLowerCase() },
      { Name: 'name', Value: name.trim() },
    ],
  });
  const res = await getClient().send(cmd);
  return {
    userConfirmed: Boolean(res.UserConfirmed),
    userSub: res.UserSub,
  };
}

export async function cognitoConfirmSignUp(email: string, code: string) {
  await getClient().send(
    new ConfirmSignUpCommand({
      ClientId: clientId,
      Username: email.trim().toLowerCase(),
      ConfirmationCode: code.trim(),
    }),
  );
}

export async function cognitoResendCode(email: string) {
  await getClient().send(
    new ResendConfirmationCodeCommand({
      ClientId: clientId,
      Username: email.trim().toLowerCase(),
    }),
  );
}

export async function cognitoSignIn(email: string, password: string): Promise<CognitoTokens> {
  const res = await getClient().send(
    new InitiateAuthCommand({
      AuthFlow: 'USER_PASSWORD_AUTH',
      ClientId: clientId,
      AuthParameters: {
        USERNAME: email.trim().toLowerCase(),
        PASSWORD: password,
      },
    }),
  );
  const result = res.AuthenticationResult;
  if (!result?.IdToken || !result?.AccessToken) {
    throw new Error('Authentication did not return session tokens.');
  }
  return {
    idToken: result.IdToken,
    accessToken: result.AccessToken,
    refreshToken: result.RefreshToken,
  };
}

export async function cognitoRefresh(refreshToken: string): Promise<CognitoTokens> {
  const res = await getClient().send(
    new InitiateAuthCommand({
      AuthFlow: 'REFRESH_TOKEN_AUTH',
      ClientId: clientId,
      AuthParameters: {
        REFRESH_TOKEN: refreshToken,
      },
    }),
  );
  const result = res.AuthenticationResult;
  if (!result?.IdToken || !result?.AccessToken) {
    throw new Error('Could not refresh Cognito session.');
  }
  return {
    idToken: result.IdToken,
    accessToken: result.AccessToken,
    refreshToken: result.RefreshToken || refreshToken,
  };
}

export async function cognitoForgotPassword(email: string) {
  await getClient().send(
    new ForgotPasswordCommand({
      ClientId: clientId,
      Username: email.trim().toLowerCase(),
    }),
  );
}

export async function cognitoConfirmForgotPassword(
  email: string,
  code: string,
  newPassword: string,
) {
  await getClient().send(
    new ConfirmForgotPasswordCommand({
      ClientId: clientId,
      Username: email.trim().toLowerCase(),
      ConfirmationCode: code.trim(),
      Password: newPassword,
    }),
  );
}

export async function cognitoUpdateName(accessToken: string, name: string) {
  await getClient().send(
    new UpdateUserAttributesCommand({
      AccessToken: accessToken,
      UserAttributes: [{ Name: 'name', Value: name.trim() }],
    }),
  );
}

export async function cognitoGlobalSignOut(accessToken: string) {
  try {
    await getClient().send(new GlobalSignOutCommand({ AccessToken: accessToken }));
  } catch {
    // Ignore revoke errors during logout so local session still clears cleanly.
  }
}
