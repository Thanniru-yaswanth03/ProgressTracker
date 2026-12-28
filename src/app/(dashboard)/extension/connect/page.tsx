import * as React from "react";
import { requireUser } from "@/server/auth/session";
import {
  isValidExtensionId,
  isValidPkceChallenge,
  validateExtensionRedirectUri,
} from "@/server/auth/extensionAuth";
import { ExtensionConnectClient } from "@/components/features/extension/ExtensionConnectClient";

export const metadata = {
  title: "Connect Chrome Extension — ProgressTracker",
  description: "Authorize the ProgressTracker Chrome extension to access your account.",
};

interface ConnectPageProps {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

function getParam(
  params: Record<string, string | string[] | undefined>,
  key: string
): string {
  const val = params[key];
  return typeof val === "string" ? val.trim() : "";
}

export default async function ExtensionConnectPage({ searchParams }: ConnectPageProps) {
  const user = await requireUser();
  const params = await searchParams;

  const extensionId = getParam(params, "extension_id");
  const redirectUri = getParam(params, "redirect_uri");
  const codeChallenge = getParam(params, "code_challenge");
  const codeChallengeMethod = getParam(params, "code_challenge_method");
  const state = getParam(params, "state");

  let validationError: string | null = null;
  if (!isValidExtensionId(extensionId)) {
    validationError = "Invalid Chrome extension identifier.";
  } else if (!validateExtensionRedirectUri(extensionId, redirectUri)) {
    validationError = "The callback URL does not match the extension identity.";
  } else if (codeChallengeMethod !== "S256" || !isValidPkceChallenge(codeChallenge)) {
    validationError = "Missing or invalid PKCE security challenge (S256 required).";
  } else if (state.length < 16) {
    validationError = "Missing or invalid authorization state token.";
  }

  return (
    <ExtensionConnectClient
      user={user}
      extensionId={extensionId}
      redirectUri={redirectUri}
      codeChallenge={codeChallenge}
      state={state}
      validationError={validationError}
    />
  );
}
