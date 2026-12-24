import { NextRequest } from 'next/server';
import {
  EDMS_BACKLOG_DESKTOP_PREFIX,
  EDMS_BACKLOG_DESKTOP_SOURCE,
  getBacklogDesktopConnectionStatus,
  proxyEdmsApiRequest,
} from '../../../../server/edmsApiProxy';

function routePath(req: NextRequest): string {
  return req.nextUrl.pathname.replace(
    new RegExp(`^${EDMS_BACKLOG_DESKTOP_PREFIX}`),
    '',
  ) || '/';
}

function proxyRequest(req: NextRequest) {
  const path = routePath(req);
  if (req.method === 'GET' && path === '/connection') {
    return getBacklogDesktopConnectionStatus();
  }

  return proxyEdmsApiRequest(req, {
    path,
    appSource: EDMS_BACKLOG_DESKTOP_SOURCE,
    retryMutations: false,
    encapsulateErrors: true,
    bufferRequestBody: true,
  });
}

export async function GET(req: NextRequest) {
  return proxyRequest(req);
}

export async function POST(req: NextRequest) {
  return proxyRequest(req);
}

export async function PUT(req: NextRequest) {
  return proxyRequest(req);
}

export async function DELETE(req: NextRequest) {
  return proxyRequest(req);
}
