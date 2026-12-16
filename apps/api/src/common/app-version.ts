/**
 * The deployed version: deploy.sh builds the image with APP_VERSION set to
 * `git describe --tags --always` ("v1.0.0", "v1.0.0-3-gabc1234", or the short
 * commit before any tag). "dev" when running from source.
 */
export const APP_VERSION = process.env.APP_VERSION?.trim() || 'dev';
