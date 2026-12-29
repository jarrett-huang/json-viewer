import * as Sentry from '@sentry/nextjs';
import { serverSentryPrivacy } from './src/sentry-server-privacy';

if (process.env.SENTRY_DSN) {
  Sentry.init({
    dsn: process.env.SENTRY_DSN,
    ...serverSentryPrivacy,
  });
}
