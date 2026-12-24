import { NextRequest } from 'next/server';
import { proxyEdmsApiRequest } from '../../../server/edmsApiProxy';

function proxyRequest(req: NextRequest) {
  return proxyEdmsApiRequest(req, {
    retryMutations: true,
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
