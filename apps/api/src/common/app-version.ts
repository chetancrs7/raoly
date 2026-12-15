/**
 * The deployed commit: deploy.sh builds the image with APP_VERSION set to
 * `git rev-parse --short HEAD`. "dev" when running from source.
 */
export const APP_VERSION = process.env.APP_VERSION?.trim() || 'dev';
