export interface AppRuntimeConfig {
  apiBaseUrl: string;
  notificationsBaseUrl: string;
  cognitoRegion: string;
  cognitoUserPoolId: string;
  cognitoClientId: string;
  cognitoDomain: string;
  cognitoRedirectUri: string;
}

function readEnv(key: string, fallback = ''): string {
  const env = import.meta.env as Record<string, string | undefined>;
  return (env[key] ?? fallback).trim();
}

export function getAppConfig(): AppRuntimeConfig {
  const apiBaseUrl = readEnv('VITE_API_BASE_URL', 'http://localhost:3000').replace(/\/+$/, '');
  const notificationsBaseUrl = (
    readEnv('VITE_NOTIFICATIONS_BASE_URL') || apiBaseUrl
  ).replace(/\/+$/, '');

  const defaultRedirect =
    typeof window !== 'undefined' ? `${window.location.origin}/auth/callback` : '';

  return {
    apiBaseUrl,
    notificationsBaseUrl,
    cognitoRegion: readEnv('VITE_COGNITO_REGION', 'us-east-1'),
    cognitoUserPoolId: readEnv('VITE_COGNITO_USER_POOL_ID'),
    cognitoClientId: readEnv('VITE_COGNITO_CLIENT_ID'),
    cognitoDomain: readEnv('VITE_COGNITO_DOMAIN').replace(/\/+$/, ''),
    cognitoRedirectUri: readEnv('VITE_COGNITO_REDIRECT_URI', defaultRedirect),
  };
}
