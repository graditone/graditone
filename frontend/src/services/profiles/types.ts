export interface Profile {
  id: string;
  name: string;
  createdAt: string;
  lastActiveAt: string;
}

export const MAX_PROFILE_NAME_LENGTH = 50;

/** Why a profile name is not acceptable, as a fact the UI can translate. */
export type ProfileNameIssue = 'empty' | 'too_long';

/** The first problem with a profile name, or null when it is usable. */
export function profileNameIssue(name: string): ProfileNameIssue | null {
  const trimmed = name.trim();
  if (trimmed.length === 0) return 'empty';
  if (trimmed.length > MAX_PROFILE_NAME_LENGTH) return 'too_long';
  return null;
}

export function validateProfileName(name: string): string | null {
  const issue = profileNameIssue(name);
  if (issue === 'empty') return 'Profile name cannot be empty';
  if (issue === 'too_long') return `Profile name cannot exceed ${MAX_PROFILE_NAME_LENGTH} characters`;
  return null;
}

export function generateProfileId(): string {
  return crypto.randomUUID();
}
