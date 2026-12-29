import type { Breadcrumb, ErrorEvent } from "@sentry/nextjs";
import { scrubBreadcrumbUrl, scrubErrorMessage, scrubStackFrames, stripJsonQueryParam } from "./sentry-scrub";

// Shared by the Node/edge initializers and the request-scoped Workers client.
export const serverSentryPrivacy = {
  dataCollection: {
    userInfo: false,
    cookies: false,
    httpHeaders: false,
    httpBodies: [],
    urlQueryParams: false,
    stackFrameVariables: false,
  },
  beforeSend(event: ErrorEvent) {
    if (event.request) {
      if (typeof event.request.url === "string") {
        event.request.url = stripJsonQueryParam(event.request.url);
      }
      // JSON documents and billing/license credentials must never enter telemetry.
      delete event.request.data;
      delete event.request.query_string;
      delete event.request.cookies;
      delete event.request.headers;
    }
    delete event.user;
    for (const exception of event.exception?.values ?? []) {
      scrubStackFrames(exception.stacktrace?.frames ?? []);
      if (typeof exception.value === "string") {
        exception.value = scrubErrorMessage(exception.value);
      }
    }
    if (typeof event.message === "string") {
      event.message = scrubErrorMessage(event.message);
    }
    return event;
  },
  beforeBreadcrumb(breadcrumb: Breadcrumb) {
    if (breadcrumb.data) {
      for (const key of ["url", "to", "from"]) {
        if (typeof breadcrumb.data[key] === "string") {
          breadcrumb.data[key] = scrubBreadcrumbUrl(breadcrumb.data[key]);
        }
      }
    }
    return breadcrumb;
  },
};
